import 'dotenv/config';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import express, { type Response } from 'express';
import cors from 'cors';
import nodemailer from 'nodemailer';
import { db, DEFAULT_EMAIL_SUBJECT_TEMPLATE, DEFAULT_EMAIL_BODY_TEMPLATE } from './db.ts';
import { computeItemStats, computeChoiceStats } from './stats.ts';
import { seedIfEmpty } from './seed.ts';
import { syncAllToSupabase, triggerBackgroundSync, getDbSyncStatus } from './supabaseSync.ts';
import { generateWordReport, getStudyFileName } from './reportService.ts';

seedIfEmpty();

const app = express();
app.use(cors());
app.use(express.json());

// SSE clients per studyId
const sseClients = new Map<string, Set<Response>>();

function broadcastStudyEvent(studyId: string, event: string, payload: unknown) {
  const clients = sseClients.get(studyId);
  if (!clients) return;
  const data = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of clients) {
    res.write(data);
  }
}

function uid(prefix: string) {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

interface StudyRow {
  id: string;
  title: string;
  description: string;
  research_question: string;
  modality: 'traditional' | 'realtime';
  variant: 'classical' | 'modified';
  expert_criteria: string;
  target_panel_size: number;
  max_rounds: number;
  current_round: number;
  round_status: 'draft' | 'open' | 'closed' | 'completed';
  consensus_rule_type: 'percentage_top2' | 'iqr' | 'combined';
  consensus_threshold_pct: number;
  consensus_max_iqr: number;
  stopping_rule: string;
  scale_type: 'likert5' | 'likert7';
  scale_labels_json: string;
  deadline: string | null;
  created_at: string;
  enable_multidim: number;
  randomize_items: number;
  framework_name: string;
  email_subject_template: string;
  email_body_template: string;
}

interface PanelistRow {
  id: string;
  study_id: string;
  anonymous_code: string;
  name: string;
  email: string;
  expertise_profile: string;
  access_token: string;
  invited_at: string;
  stakeholder_group: string;
  years_experience: number;
  last_emailed_at: string | null;
  email_count: number;
}

interface SmtpConfigRow {
  id: number;
  host: string;
  port: number;
  secure: number;
  username: string;
  password: string;
  from_name: string;
  from_email: string;
  updated_at: string;
}

interface EmailLogRow {
  id: string;
  study_id: string;
  panelist_id: string | null;
  recipient_name: string;
  recipient_email: string;
  subject: string;
  body: string;
  delivery_mode: string;
  status: string;
  error_message: string;
  sent_at: string;
}

function renderEmailTemplate(template: string, vars: Record<string, string>): string {
  let out = template;
  for (const [key, val] of Object.entries(vars)) {
    out = out.split(`{{${key}}}`).join(val);
  }
  return out;
}

interface ItemRow {
  id: string;
  study_id: string;
  round_introduced: number;
  item_type: 'rating' | 'open_ended' | 'multiple_choice';
  category: string;
  prompt: string;
  description: string;
  sort_order: number;
  pro_args: string;
  contra_args: string;
  options_json: string;
  allow_multiple: number;
}

interface ResponseRow {
  id: string;
  study_id: string;
  item_id: string;
  panelist_id: string;
  round: number;
  score: number | null;
  text_response: string;
  revision_count: number;
  updated_at: string;
  desirability: number | null;
  impact: number | null;
  confidence: number | null;
  text_contra: string;
  selected_options_json: string;
}

function safeParseArray(jsonStr: string | undefined | null): string[] {
  if (!jsonStr) return [];
  try {
    const parsed = JSON.parse(jsonStr);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function buildStudyDetail(studyId: string) {
  const study = db.prepare('SELECT * FROM studies WHERE id = ?').get(studyId) as StudyRow | undefined;
  if (!study) return null;

  const panelists = db
    .prepare('SELECT * FROM panelists WHERE study_id = ? ORDER BY anonymous_code ASC')
    .all(studyId) as unknown as PanelistRow[];

  const items = db
    .prepare('SELECT * FROM items WHERE study_id = ? ORDER BY sort_order ASC, round_introduced ASC')
    .all(studyId) as unknown as ItemRow[];

  const allResponses = db
    .prepare('SELECT * FROM responses WHERE study_id = ?')
    .all(studyId) as unknown as ResponseRow[];

  const panelistById = new Map(panelists.map((p) => [p.id, p]));
  const scaleMax = study.scale_type === 'likert7' ? 7 : 5;

  const enrichedItems = items.map((item) => {
    const itemResponses = allResponses.filter((r) => r.item_id === item.id);
    const maxRoundToShow = study.modality === 'realtime' ? 1 : study.current_round;
    const itemOptions = safeParseArray(item.options_json);

    const roundsData: Record<
      number,
      {
        stats: ReturnType<typeof computeItemStats>;
        choiceStats?: ReturnType<typeof computeChoiceStats>;
        rationales: Array<{
          panelist_id: string;
          anonymous_code: string;
          stakeholder_group: string;
          score: number | null;
          desirability?: number | null;
          impact?: number | null;
          confidence?: number | null;
          selected_options: string[];
          text_response: string;
          text_contra: string;
          revision_count: number;
          updated_at: string;
        }>;
      }
    > = {};

    for (let r = item.round_introduced; r <= maxRoundToShow; r++) {
      const roundResps = itemResponses.filter((resp) => resp.round === r);
      const samples = roundResps
        .filter((resp): resp is ResponseRow & { score: number } => resp.score !== null)
        .map((resp) => ({
          score: resp.score,
          desirability: resp.desirability,
          impact: resp.impact,
          confidence: resp.confidence,
          stakeholderGroup: panelistById.get(resp.panelist_id)?.stakeholder_group ?? 'General',
        }));

      let pairedPrev: Array<{ prev: number; curr: number }> | undefined;
      if (study.modality === 'traditional' && r > item.round_introduced) {
        const prevResps = itemResponses.filter((resp) => resp.round === r - 1 && resp.score !== null);
        const prevMap = new Map(prevResps.map((resp) => [resp.panelist_id, resp.score as number]));
        pairedPrev = [];
        for (const curr of roundResps) {
          if (curr.score !== null && prevMap.has(curr.panelist_id)) {
            pairedPrev.push({ prev: prevMap.get(curr.panelist_id)!, curr: curr.score });
          }
        }
      }

      const stats = computeItemStats(
        samples,
        scaleMax,
        study.consensus_threshold_pct,
        study.consensus_max_iqr,
        study.consensus_rule_type,
        pairedPrev
      );

      const choiceStats =
        item.item_type === 'multiple_choice'
          ? computeChoiceStats(
              roundResps.map((resp) => safeParseArray(resp.selected_options_json)),
              itemOptions
            )
          : undefined;

      const rationales = roundResps
        .filter(
          (resp) =>
            resp.text_response.trim().length > 0 ||
            resp.text_contra.trim().length > 0 ||
            resp.score !== null ||
            safeParseArray(resp.selected_options_json).length > 0
        )
        .map((resp) => ({
          panelist_id: resp.panelist_id,
          anonymous_code: panelistById.get(resp.panelist_id)?.anonymous_code ?? 'EXP-??',
          stakeholder_group: panelistById.get(resp.panelist_id)?.stakeholder_group ?? 'General',
          score: resp.score,
          desirability: resp.desirability,
          impact: resp.impact,
          confidence: resp.confidence,
          selected_options: safeParseArray(resp.selected_options_json),
          text_response: resp.text_response,
          text_contra: resp.text_contra,
          revision_count: resp.revision_count,
          updated_at: resp.updated_at,
        }));

      roundsData[r] = { stats, choiceStats, rationales };
    }

    const currentRoundStats = roundsData[maxRoundToShow]?.stats ?? null;
    const currentChoiceStats = roundsData[maxRoundToShow]?.choiceStats ?? null;

    return {
      ...item,
      options: itemOptions,
      allow_multiple: Boolean(item.allow_multiple),
      roundsData,
      currentStats: currentRoundStats,
      currentChoiceStats,
    };
  });

  // Participation per round
  const participationByRound: Record<number, { responded: number; total: number; ratePct: number }> = {};
  const maxR = study.modality === 'realtime' ? 1 : study.current_round;
  for (let r = 1; r <= maxR; r++) {
    const activePanelists = new Set(
      allResponses.filter((resp) => resp.round === r).map((resp) => resp.panelist_id)
    );
    const total = panelists.length;
    const responded = activePanelists.size;
    participationByRound[r] = {
      responded,
      total,
      ratePct: total > 0 ? Math.round((responded / total) * 100) : 0,
    };
  }

  const emailLogs = db
    .prepare('SELECT * FROM email_logs WHERE study_id = ? ORDER BY sent_at DESC LIMIT 50')
    .all(studyId) as unknown as EmailLogRow[];

  return {
    ...study,
    email_subject_template: study.email_subject_template || DEFAULT_EMAIL_SUBJECT_TEMPLATE,
    email_body_template: study.email_body_template || DEFAULT_EMAIL_BODY_TEMPLATE,
    scale_labels: JSON.parse(study.scale_labels_json),
    panelists,
    items: enrichedItems,
    participationByRound,
    emailLogs,
  };
}

// List studies
app.get('/api/studies', (_req, res) => {
  const studies = db.prepare('SELECT * FROM studies ORDER BY created_at DESC').all() as unknown as StudyRow[];
  const summaries = studies.map((s) => {
    const detail = buildStudyDetail(s.id)!;
    const ratingItems = detail.items.filter((i) => i.item_type === 'rating');
    const consensusCount = ratingItems.filter((i) => i.currentStats?.consensusReached).length;
    const currentPart = detail.participationByRound[s.modality === 'realtime' ? 1 : s.current_round] ?? {
      responded: 0,
      total: 0,
      ratePct: 0,
    };
    return {
      id: s.id,
      title: s.title,
      description: s.description,
      modality: s.modality,
      variant: s.variant,
      current_round: s.current_round,
      max_rounds: s.max_rounds,
      round_status: s.round_status,
      scale_type: s.scale_type,
      panelistCount: detail.panelists.length,
      target_panel_size: s.target_panel_size,
      ratingItemCount: ratingItems.length,
      consensusCount,
      participation: currentPart,
      deadline: s.deadline,
      created_at: s.created_at,
    };
  });
  res.json(summaries);
});

// Create study
app.post('/api/studies', (req, res) => {
  const body = req.body;
  const id = uid('study');
  const now = new Date().toISOString();

  const scaleType = body.scale_type === 'likert7' ? 'likert7' : 'likert5';
  const defaultLabels =
    scaleType === 'likert7'
      ? {
          1: 'Totalmente en desacuerdo',
          2: 'Muy en desacuerdo',
          3: 'Algo en desacuerdo',
          4: 'Neutral',
          5: 'Algo de acuerdo',
          6: 'Muy de acuerdo',
          7: 'Totalmente de acuerdo',
        }
      : {
          1: 'Nada relevante / Total desacuerdo',
          2: 'Poco relevante / Desacuerdo',
          3: 'Moderadamente relevante / Neutral',
          4: 'Muy relevante / De acuerdo',
          5: 'Crítico / Total acuerdo',
        };

  db.prepare(`
    INSERT INTO studies (
      id, title, description, research_question, modality, variant,
      expert_criteria, target_panel_size, max_rounds, current_round, round_status,
      consensus_rule_type, consensus_threshold_pct, consensus_max_iqr, stopping_rule,
      scale_type, scale_labels_json, deadline, created_at,
      enable_multidim, randomize_items, framework_name
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    body.title || 'Nuevo Estudio Delphi',
    body.description || '',
    body.research_question || '',
    body.modality === 'realtime' ? 'realtime' : 'traditional',
    body.variant === 'classical' ? 'classical' : 'modified',
    body.expert_criteria || 'Expertos con trayectoria comprobada en el dominio del estudio.',
    Number(body.target_panel_size) || 12,
    body.modality === 'realtime' ? 1 : Number(body.max_rounds) || 3,
    1,
    'open',
    body.consensus_rule_type || 'combined',
    Number(body.consensus_threshold_pct) || 75,
    Number(body.consensus_max_iqr) || 1.0,
    body.stopping_rule || 'Consenso ≥75% con IQR ≤ 1.0 o cumplimiento del límite de rondas/fecha.',
    scaleType,
    JSON.stringify(body.scale_labels || defaultLabels),
    body.deadline || null,
    now,
    body.enable_multidim ? 1 : 0,
    body.randomize_items ? 1 : 0,
    body.framework_name || ''
  );

  const itemsInput = Array.isArray(body.items) ? body.items : [];
  const insertItem = db.prepare(`
    INSERT INTO items (id, study_id, round_introduced, item_type, category, prompt, description, sort_order, pro_args, contra_args, options_json, allow_multiple)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  itemsInput.forEach((it: { item_type?: string; category?: string; prompt: string; description?: string; pro_args?: string; contra_args?: string; options?: string[]; allow_multiple?: boolean }, idx: number) => {
    if (it.prompt && it.prompt.trim()) {
      const itemType =
        it.item_type === 'open_ended'
          ? 'open_ended'
          : it.item_type === 'multiple_choice'
          ? 'multiple_choice'
          : 'rating';
      insertItem.run(
        uid('item'),
        id,
        1,
        itemType,
        it.category || 'General',
        it.prompt.trim(),
        it.description || '',
        idx + 1,
        it.pro_args || '',
        it.contra_args || '',
        JSON.stringify(Array.isArray(it.options) ? it.options.filter((o) => String(o).trim()) : []),
        it.allow_multiple ? 1 : 0
      );
    }
  });

  const panelistsInput = Array.isArray(body.panelists) ? body.panelists : [];
  const insertPan = db.prepare(`
    INSERT INTO panelists (id, study_id, anonymous_code, name, email, expertise_profile, access_token, invited_at, stakeholder_group, years_experience)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  panelistsInput.forEach((p: { name: string; email?: string; expertise_profile?: string; stakeholder_group?: string; years_experience?: number }, idx: number) => {
    if (p.name && p.name.trim()) {
      const code = `EXP-${String(idx + 1).padStart(2, '0')}`;
      const token = `${id.slice(-4)}-${crypto.randomBytes(3).toString('hex')}`;
      insertPan.run(
        uid('pan'),
        id,
        code,
        p.name.trim(),
        p.email || '',
        p.expertise_profile || '',
        token,
        now,
        p.stakeholder_group || 'General',
        Number(p.years_experience) || 5
      );
    }
  });

  triggerBackgroundSync();
  res.status(201).json(buildStudyDetail(id));
});

// DB sync status
app.get('/api/db-status', (_req, res) => {
  res.json(getDbSyncStatus());
});

// Get study detail
app.get('/api/studies/:id', (req, res) => {
  const detail = buildStudyDetail(req.params.id);
  if (!detail) return res.status(404).json({ error: 'Estudio no encontrado' });
  res.json(detail);
});

// Delete study
app.delete('/api/studies/:id', (req, res) => {
  db.prepare('DELETE FROM studies WHERE id = ?').run(req.params.id);
  triggerBackgroundSync();
  res.json({ ok: true });
});

// Add panelist
app.post('/api/studies/:id/panelists', (req, res) => {
  const studyId = req.params.id;
  const countRow = db.prepare('SELECT COUNT(*) as cnt FROM panelists WHERE study_id = ?').get(studyId) as { cnt: number };
  const nextNum = countRow.cnt + 1;
  const code = `EXP-${String(nextNum).padStart(2, '0')}`;
  const token = `${studyId.slice(-4)}-${crypto.randomBytes(3).toString('hex')}`;
  const id = uid('pan');
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO panelists (id, study_id, anonymous_code, name, email, expertise_profile, access_token, invited_at, stakeholder_group, years_experience)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    studyId,
    code,
    req.body.name || `Experto ${nextNum}`,
    req.body.email || '',
    req.body.expertise_profile || '',
    token,
    now,
    req.body.stakeholder_group || 'General',
    Number(req.body.years_experience) || 5
  );

  triggerBackgroundSync();
  res.status(201).json(buildStudyDetail(studyId));
});

app.delete('/api/studies/:id/panelists/:panelistId', (req, res) => {
  db.prepare('DELETE FROM panelists WHERE id = ? AND study_id = ?').run(req.params.panelistId, req.params.id);
  triggerBackgroundSync();
  res.json(buildStudyDetail(req.params.id));
});

// SMTP Configuration
function getEffectiveSmtp() {
  const row = db.prepare('SELECT * FROM smtp_config WHERE id = 1').get() as SmtpConfigRow | undefined;
  const host = row?.host || process.env.SMTP_HOST || '';
  const port = row?.host ? row.port : Number(process.env.SMTP_PORT) || 587;
  const secure = row?.host ? Boolean(row.secure) : process.env.SMTP_SECURE === 'true';
  const username = row?.host ? row.username : process.env.SMTP_USER || '';
  const password = row?.host ? row.password : process.env.SMTP_PASS || '';
  const from_name = row?.from_name || 'Plataforma Delphilab';
  const from_email = row?.from_email || process.env.SMTP_FROM || username || 'noreply@delphilab.local';
  return { host, port, secure, username, password, from_name, from_email };
}

app.get('/api/smtp-config', (_req, res) => {
  triggerBackgroundSync();
  const cfg = getEffectiveSmtp();
  res.json({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    username: cfg.username,
    has_password: Boolean(cfg.password),
    from_name: cfg.from_name,
    from_email: cfg.from_email,
    configured: Boolean(cfg.host),
  });
});

app.put('/api/smtp-config', (req, res) => {
  const existing = db.prepare('SELECT * FROM smtp_config WHERE id = 1').get() as SmtpConfigRow | undefined;
  const {
    host = '',
    port = 587,
    secure = false,
    username = '',
    password = '',
    keep_existing_password = true,
    from_name = 'Plataforma Delphilab',
    from_email = '',
  } = req.body as {
    host?: string;
    port?: number;
    secure?: boolean;
    username?: string;
    password?: string;
    keep_existing_password?: boolean;
    from_name?: string;
    from_email?: string;
  };

  const finalPassword = password ? password : keep_existing_password && existing ? existing.password : '';
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO smtp_config (id, host, port, secure, username, password, from_name, from_email, updated_at)
    VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      host = excluded.host,
      port = excluded.port,
      secure = excluded.secure,
      username = excluded.username,
      password = excluded.password,
      from_name = excluded.from_name,
      from_email = excluded.from_email,
      updated_at = excluded.updated_at
  `).run(
    host.trim(),
    Number(port) || 587,
    secure ? 1 : 0,
    username.trim(),
    finalPassword,
    from_name.trim() || 'Plataforma Delphilab',
    from_email.trim(),
    now
  );

  triggerBackgroundSync();
  const cfg = getEffectiveSmtp();
  res.json({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    username: cfg.username,
    has_password: Boolean(cfg.password),
    from_name: cfg.from_name,
    from_email: cfg.from_email,
    configured: Boolean(cfg.host),
  });
});

// Update email invitation template for a study
app.put('/api/studies/:id/email-template', (req, res) => {
  const study = db.prepare('SELECT id FROM studies WHERE id = ?').get(req.params.id) as { id: string } | undefined;
  if (!study) return res.status(404).json({ error: 'Estudio no encontrado' });

  const subjectTemplate = String(req.body.email_subject_template ?? DEFAULT_EMAIL_SUBJECT_TEMPLATE);
  const bodyTemplate = String(req.body.email_body_template ?? DEFAULT_EMAIL_BODY_TEMPLATE);

  db.prepare('UPDATE studies SET email_subject_template = ?, email_body_template = ? WHERE id = ?').run(
    subjectTemplate,
    bodyTemplate,
    study.id
  );

  triggerBackgroundSync();
  res.json(buildStudyDetail(study.id));
});

// Send email invitations (individual, pending, or all)
app.post('/api/studies/:id/send-emails', async (req, res) => {
  const study = db.prepare('SELECT * FROM studies WHERE id = ?').get(req.params.id) as StudyRow | undefined;
  if (!study) return res.status(404).json({ error: 'Estudio no encontrado' });

  const {
    target = 'all',
    subject_template,
    body_template,
    save_template = false,
    base_url,
  } = req.body as {
    target?: 'all' | 'pending' | string[];
    subject_template?: string;
    body_template?: string;
    save_template?: boolean;
    base_url?: string;
  };

  const finalSubjectTpl =
    subject_template !== undefined
      ? subject_template
      : study.email_subject_template || DEFAULT_EMAIL_SUBJECT_TEMPLATE;
  const finalBodyTpl =
    body_template !== undefined
      ? body_template
      : study.email_body_template || DEFAULT_EMAIL_BODY_TEMPLATE;

  if (save_template) {
    db.prepare('UPDATE studies SET email_subject_template = ?, email_body_template = ? WHERE id = ?').run(
      finalSubjectTpl,
      finalBodyTpl,
      study.id
    );
  }

  const allPanelists = db
    .prepare('SELECT * FROM panelists WHERE study_id = ? ORDER BY anonymous_code ASC')
    .all(study.id) as unknown as PanelistRow[];

  let targets: PanelistRow[] = [];
  if (Array.isArray(target)) {
    const idSet = new Set(target);
    targets = allPanelists.filter((p) => idSet.has(p.id) && p.email.trim().length > 0);
  } else if (target === 'pending') {
    const activeRound = study.modality === 'realtime' ? 1 : study.current_round;
    const respondedRows = db
      .prepare('SELECT DISTINCT panelist_id FROM responses WHERE study_id = ? AND round = ?')
      .all(study.id, activeRound) as unknown as Array<{ panelist_id: string }>;
    const respondedSet = new Set(respondedRows.map((r) => r.panelist_id));
    targets = allPanelists.filter((p) => !respondedSet.has(p.id) && p.email.trim().length > 0);
  } else {
    targets = allPanelists.filter((p) => p.email.trim().length > 0);
  }

  if (targets.length === 0) {
    return res.status(400).json({ error: 'No hay destinatarios con correo electrónico válido en esta selección.' });
  }

  const origin =
    (base_url && base_url.replace(/\/+$/, '')) ||
    `${req.protocol}://${req.get('host')}`;

  const smtp = getEffectiveSmtp();
  const hasSmtp = Boolean(smtp.host);
  const transporter = hasSmtp
    ? nodemailer.createTransport({
        host: smtp.host,
        port: smtp.port,
        secure: smtp.secure,
        auth: smtp.username ? { user: smtp.username, pass: smtp.password } : undefined,
      })
    : null;

  const insertLog = db.prepare(`
    INSERT INTO email_logs (id, study_id, panelist_id, recipient_name, recipient_email, subject, body, delivery_mode, status, error_message, sent_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const updatePanelistEmail = db.prepare(`
    UPDATE panelists SET last_emailed_at = ?, email_count = COALESCE(email_count, 0) + 1 WHERE id = ?
  `);

  let sentCount = 0;
  let failedCount = 0;
  const results: Array<{ panelist_id: string; email: string; status: string; error?: string }> = [];

  for (const p of targets) {
    const vars: Record<string, string> = {
      nombre: p.name,
      codigo_anonimo: p.anonymous_code,
      enlace_acceso: `${origin}/?token=${p.access_token}`,
      token: p.access_token,
      titulo_estudio: study.title,
      pregunta_investigacion: study.research_question || '',
      modalidad:
        study.modality === 'realtime'
          ? 'Real-Time Delphi (Tiempo Real)'
          : `Delphi Tradicional (Ronda ${study.current_round} de ${study.max_rounds})`,
      ronda_actual: study.modality === 'realtime' ? 'Tiempo Real' : `Ronda ${study.current_round}`,
      fecha_limite: study.deadline || 'Sin fecha límite definida',
    };

    const renderedSubject = renderEmailTemplate(finalSubjectTpl, vars);
    const renderedBody = renderEmailTemplate(finalBodyTpl, vars);
    const now = new Date().toISOString();

    if (transporter) {
      try {
        await transporter.sendMail({
          from: `"${smtp.from_name}" <${smtp.from_email}>`,
          to: `"${p.name}" <${p.email}>`,
          subject: renderedSubject,
          text: renderedBody,
        });
        insertLog.run(
          uid('mail'),
          study.id,
          p.id,
          p.name,
          p.email,
          renderedSubject,
          renderedBody,
          'smtp',
          'sent',
          '',
          now
        );
        updatePanelistEmail.run(now, p.id);
        sentCount++;
        results.push({ panelist_id: p.id, email: p.email, status: 'sent' });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        insertLog.run(
          uid('mail'),
          study.id,
          p.id,
          p.name,
          p.email,
          renderedSubject,
          renderedBody,
          'smtp',
          'failed',
          msg,
          now
        );
        failedCount++;
        results.push({ panelist_id: p.id, email: p.email, status: 'failed', error: msg });
      }
    } else {
      insertLog.run(
        uid('mail'),
        study.id,
        p.id,
        p.name,
        p.email,
        renderedSubject,
        renderedBody,
        'simulated',
        'logged',
        '',
        now
      );
      updatePanelistEmail.run(now, p.id);
      sentCount++;
      results.push({ panelist_id: p.id, email: p.email, status: 'logged' });
    }
  }

  triggerBackgroundSync();
  res.json({
    ok: true,
    sentCount,
    failedCount,
    deliveryMode: hasSmtp ? 'smtp' : 'simulated',
    results,
    study: buildStudyDetail(study.id),
  });
});

// Add item
app.post('/api/studies/:id/items', (req, res) => {
  const study = db.prepare('SELECT * FROM studies WHERE id = ?').get(req.params.id) as StudyRow | undefined;
  if (!study) return res.status(404).json({ error: 'Estudio no encontrado' });

  const maxSort = db
    .prepare('SELECT COALESCE(MAX(sort_order), 0) as m FROM items WHERE study_id = ?')
    .get(study.id) as { m: number };

  const roundIntroduced = Number(req.body.round_introduced) || study.current_round;
  const itemType =
    req.body.item_type === 'open_ended'
      ? 'open_ended'
      : req.body.item_type === 'multiple_choice'
      ? 'multiple_choice'
      : 'rating';
  const optionsArr = Array.isArray(req.body.options)
    ? req.body.options.map((o: unknown) => String(o).trim()).filter(Boolean)
    : [];

  db.prepare(`
    INSERT INTO items (id, study_id, round_introduced, item_type, category, prompt, description, sort_order, pro_args, contra_args, options_json, allow_multiple)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    uid('item'),
    study.id,
    roundIntroduced,
    itemType,
    req.body.category || 'General',
    req.body.prompt,
    req.body.description || '',
    maxSort.m + 1,
    req.body.pro_args || '',
    req.body.contra_args || '',
    JSON.stringify(optionsArr),
    req.body.allow_multiple ? 1 : 0
  );

  broadcastStudyEvent(study.id, 'study_updated', { reason: 'item_added' });
  triggerBackgroundSync();
  res.status(201).json(buildStudyDetail(study.id));
});

// Systematize open-ended responses into structured concepts for multiple-choice alternatives
const SPANISH_STOPWORDS = new Set([
  'para', 'como', 'sobre', 'entre', 'ante', 'bajo', 'desde', 'hasta', 'hacia', 'segun',
  'cuando', 'donde', 'quien', 'cual', 'cuyo', 'este', 'esta', 'estos', 'estas', 'ese',
  'esa', 'esos', 'esas', 'aquel', 'todo', 'toda', 'todos', 'todas', 'otro', 'otra',
  'otros', 'otras', 'mismo', 'misma', 'cada', 'muy', 'mas', 'menos', 'pero', 'sino',
  'porque', 'aunque', 'mientras', 'ademas', 'tambien', 'incluso', 'solo', 'solamente',
  'tiene', 'tienen', 'falta', 'faltan', 'observa', 'existe', 'existen', 'hace', 'hacen',
  'puede', 'pueden', 'debe', 'deben', 'siendo', 'estar', 'estan', 'haber', 'muchas',
  'muchos', 'poco', 'poca', 'mayor', 'menor', 'gran', 'grandes', 'hoy', 'actualmente',
  'aun', 'todavia', 'brecha', 'brechas', 'principal', 'principales', 'nivel', 'niveles',
]);

function normalizeText(str: string) {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

app.post('/api/studies/:id/items/:itemId/systematize', (req, res) => {
  const { id: studyId, itemId } = req.params;
  const item = db
    .prepare('SELECT * FROM items WHERE id = ? AND study_id = ?')
    .get(itemId, studyId) as ItemRow | undefined;
  if (!item) return res.status(404).json({ error: 'Ítem no encontrado' });

  const panelists = db
    .prepare('SELECT id, anonymous_code FROM panelists WHERE study_id = ?')
    .all(studyId) as unknown as Array<{ id: string; anonymous_code: string }>;
  const codeMap = new Map(panelists.map((p) => [p.id, p.anonymous_code]));

  const resps = db
    .prepare('SELECT * FROM responses WHERE study_id = ? AND item_id = ?')
    .all(studyId, itemId) as unknown as ResponseRow[];

  const clusters: Array<{
    keyTokens: Set<string>;
    label: string;
    count: number;
    sources: Set<string>;
    excerpt: string;
  }> = [];

  for (const r of resps) {
    const raw = r.text_response.trim();
    if (!raw) continue;
    const code = codeMap.get(r.panelist_id) ?? 'EXP';
    const clauses = raw
      .split(/[.;\n]|(?:\s+(?:y|e|además|más)\s+)/i)
      .map((c) => c.trim())
      .filter((c) => c.length >= 8);

    for (const clause of clauses) {
      const words = normalizeText(clause)
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 4 && !SPANISH_STOPWORDS.has(w));
      if (words.length === 0) continue;

      const tokenSet = new Set(words.map((w) => w.slice(0, 6)));
      const matched = clusters.find((cl) => {
        let overlap = 0;
        for (const t of tokenSet) {
          if (cl.keyTokens.has(t)) overlap++;
        }
        return overlap >= 1 && (tokenSet.size <= 3 || overlap >= 2);
      });

      const cleanLabel =
        clause.length > 68 ? `${clause.slice(0, 65).trim()}...` : clause.charAt(0).toUpperCase() + clause.slice(1);

      if (matched) {
        matched.count++;
        matched.sources.add(code);
        for (const t of tokenSet) matched.keyTokens.add(t);
        if (cleanLabel.length < matched.excerpt.length) {
          matched.label = cleanLabel;
        }
      } else {
        clusters.push({
          keyTokens: tokenSet,
          label: cleanLabel,
          count: 1,
          sources: new Set([code]),
          excerpt: clause,
        });
      }
    }
  }

  const concepts = clusters
    .sort((a, b) => b.sources.size - a.sources.size || b.count - a.count)
    .slice(0, 10)
    .map((c) => ({
      label: c.label,
      count: c.sources.size,
      sources: Array.from(c.sources),
      excerpt: c.excerpt,
    }));

  res.json({
    item_id: itemId,
    source_prompt: item.prompt,
    total_responses: resps.filter((r) => r.text_response.trim().length > 0).length,
    concepts,
  });
});

app.delete('/api/studies/:id/items/:itemId', (req, res) => {
  db.prepare('DELETE FROM items WHERE id = ? AND study_id = ?').run(req.params.itemId, req.params.id);
  broadcastStudyEvent(req.params.id, 'study_updated', { reason: 'item_deleted' });
  triggerBackgroundSync();
  res.json(buildStudyDetail(req.params.id));
});

// Round lifecycle actions
app.post('/api/studies/:id/round-action', (req, res) => {
  const study = db.prepare('SELECT * FROM studies WHERE id = ?').get(req.params.id) as StudyRow | undefined;
  if (!study) return res.status(404).json({ error: 'Estudio no encontrado' });

  const { action } = req.body as { action: string };
  if (action === 'close_round') {
    db.prepare('UPDATE studies SET round_status = ? WHERE id = ?').run('closed', study.id);
  } else if (action === 'open_next_round') {
    const nextRound = study.current_round + 1;
    const newMax = Math.max(study.max_rounds, nextRound);
    db.prepare('UPDATE studies SET current_round = ?, max_rounds = ?, round_status = ? WHERE id = ?').run(
      nextRound,
      newMax,
      'open',
      study.id
    );
  } else if (action === 'complete_study') {
    db.prepare('UPDATE studies SET round_status = ? WHERE id = ?').run('completed', study.id);
  } else if (action === 'reopen_study') {
    db.prepare('UPDATE studies SET round_status = ? WHERE id = ?').run('open', study.id);
  }

  broadcastStudyEvent(study.id, 'study_updated', { reason: action });
  triggerBackgroundSync();
  res.json(buildStudyDetail(study.id));
});

// Export CSV / JSON
app.get('/api/studies/:id/export', (req, res) => {
  const detail = buildStudyDetail(req.params.id);
  if (!detail) return res.status(404).json({ error: 'Estudio no encontrado' });

  if (req.query.format === 'csv') {
    const lines = [
      'item_id,category,prompt,round,n,mean,median,q1,q3,iqr,sd,agreement_pct,consensus_reached,stability_pct',
    ];
    for (const item of detail.items) {
      if (item.item_type !== 'rating') continue;
      for (const [rStr, rData] of Object.entries(item.roundsData)) {
        const s = rData.stats;
        const safePrompt = `"${item.prompt.replace(/"/g, '""')}"`;
        const safeCat = `"${item.category.replace(/"/g, '""')}"`;
        lines.push(
          [
            item.id,
            safeCat,
            safePrompt,
            rStr,
            s.n,
            s.mean ?? '',
            s.median ?? '',
            s.q1 ?? '',
            s.q3 ?? '',
            s.iqr ?? '',
            s.sd ?? '',
            s.agreementPct ?? '',
            s.consensusReached ? 'SI' : 'NO',
            s.stabilityPct ?? '',
          ].join(',')
        );
      }
    }
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="delphi-${detail.id}.csv"`);
    return res.send(lines.join('\n'));
  }

  res.json(detail);
});

// Export Word report
app.get('/api/studies/:id/report-word', async (req, res) => {
  const detail = buildStudyDetail(req.params.id);
  if (!detail) return res.status(404).json({ error: 'Estudio no encontrado' });

  try {
    const buffer = await generateWordReport(detail);
    const fileName = getStudyFileName(detail);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.setHeader('Content-Length', buffer.length);
    return res.send(buffer);
  } catch (err) {
    console.error('Error generating Word report:', err);
    return res.status(500).json({ error: 'Error al generar el informe Word' });
  }
});

// Panelist portal view (anonymized + controlled feedback)
app.get('/api/join/:token', (req, res) => {
  const panelist = db
    .prepare('SELECT * FROM panelists WHERE access_token = ?')
    .get(req.params.token) as PanelistRow | undefined;

  if (!panelist) return res.status(404).json({ error: 'Token de acceso inválido o expirado' });

  const study = db.prepare('SELECT * FROM studies WHERE id = ?').get(panelist.study_id) as StudyRow | undefined;
  if (!study) return res.status(404).json({ error: 'Estudio no encontrado' });

  const items = db
    .prepare('SELECT * FROM items WHERE study_id = ? AND round_introduced <= ? ORDER BY sort_order ASC')
    .all(study.id, study.modality === 'realtime' ? 1 : study.current_round) as unknown as ItemRow[];

  const allResponses = db
    .prepare('SELECT * FROM responses WHERE study_id = ?')
    .all(study.id) as unknown as ResponseRow[];

  const panelists = db
    .prepare('SELECT id, anonymous_code FROM panelists WHERE study_id = ?')
    .all(study.id) as unknown as Array<{ id: string; anonymous_code: string }>;
  const codeMap = new Map(panelists.map((p) => [p.id, p.anonymous_code]));

  const scaleMax = study.scale_type === 'likert7' ? 7 : 5;
  const activeRound = study.modality === 'realtime' ? 1 : study.current_round;

  const portalItems = items.map((item) => {
    const itemResps = allResponses.filter((r) => r.item_id === item.id);
    const itemOptions = safeParseArray(item.options_json);
    const myCurrentRaw = itemResps.find((r) => r.panelist_id === panelist.id && r.round === activeRound) ?? null;
    const myCurrent = myCurrentRaw
      ? {
          ...myCurrentRaw,
          selected_options: safeParseArray(myCurrentRaw.selected_options_json),
        }
      : null;
    const myPreviousRaw =
      study.modality === 'traditional' && activeRound > 1
        ? itemResps.find((r) => r.panelist_id === panelist.id && r.round === activeRound - 1) ?? null
        : null;
    const myPrevious = myPreviousRaw
      ? {
          ...myPreviousRaw,
          selected_options: safeParseArray(myPreviousRaw.selected_options_json),
        }
      : null;

    let feedback: {
      sourceRound: number;
      stats: ReturnType<typeof computeItemStats>;
      choiceStats?: ReturnType<typeof computeChoiceStats>;
      peerRationales: Array<{
        anonymous_code: string;
        score: number | null;
        selected_options: string[];
        text_response: string;
        text_contra: string;
      }>;
    } | null = null;

    if (study.modality === 'traditional' && activeRound > 1 && item.round_introduced < activeRound) {
      const prevRound = activeRound - 1;
      const prevResps = itemResps.filter((r) => r.round === prevRound);
      const samples = prevResps
        .filter((r): r is ResponseRow & { score: number } => r.score !== null)
        .map((r) => ({ score: r.score, desirability: r.desirability, impact: r.impact, confidence: r.confidence }));
      feedback = {
        sourceRound: prevRound,
        stats: computeItemStats(
          samples,
          scaleMax,
          study.consensus_threshold_pct,
          study.consensus_max_iqr,
          study.consensus_rule_type
        ),
        choiceStats:
          item.item_type === 'multiple_choice'
            ? computeChoiceStats(
                prevResps.map((r) => safeParseArray(r.selected_options_json)),
                itemOptions
              )
            : undefined,
        peerRationales: prevResps
          .filter((r) => r.text_response.trim().length > 0 || r.text_contra.trim().length > 0)
          .map((r) => ({
            anonymous_code: codeMap.get(r.panelist_id) ?? 'EXP',
            score: r.score,
            selected_options: safeParseArray(r.selected_options_json),
            text_response: r.text_response,
            text_contra: r.text_contra,
          })),
      };
    } else if (study.modality === 'realtime' && myCurrent !== null) {
      const rtResps = itemResps.filter((r) => r.round === 1);
      const samples = rtResps
        .filter((r): r is ResponseRow & { score: number } => r.score !== null)
        .map((r) => ({ score: r.score, desirability: r.desirability, impact: r.impact, confidence: r.confidence }));
      feedback = {
        sourceRound: 1,
        stats: computeItemStats(
          samples,
          scaleMax,
          study.consensus_threshold_pct,
          study.consensus_max_iqr,
          study.consensus_rule_type
        ),
        choiceStats:
          item.item_type === 'multiple_choice'
            ? computeChoiceStats(
                rtResps.map((r) => safeParseArray(r.selected_options_json)),
                itemOptions
              )
            : undefined,
        peerRationales: rtResps
          .filter((r) => r.text_response.trim().length > 0 || r.text_contra.trim().length > 0)
          .map((r) => ({
            anonymous_code: codeMap.get(r.panelist_id) ?? 'EXP',
            score: r.score,
            selected_options: safeParseArray(r.selected_options_json),
            text_response: r.text_response,
            text_contra: r.text_contra,
          })),
      };
    }

    return {
      ...item,
      options: itemOptions,
      allow_multiple: Boolean(item.allow_multiple),
      myCurrent,
      myPrevious,
      feedback,
    };
  });

  res.json({
    study: {
      ...study,
      scale_labels: JSON.parse(study.scale_labels_json),
    },
    panelist: {
      id: panelist.id,
      anonymous_code: panelist.anonymous_code,
      expertise_profile: panelist.expertise_profile,
    },
    items: portalItems,
  });
});

// Panelist submit / revise response
app.post('/api/join/:token/respond', (req, res) => {
  const panelist = db
    .prepare('SELECT * FROM panelists WHERE access_token = ?')
    .get(req.params.token) as PanelistRow | undefined;
  if (!panelist) return res.status(404).json({ error: 'Token inválido' });

  const study = db.prepare('SELECT * FROM studies WHERE id = ?').get(panelist.study_id) as StudyRow | undefined;
  if (!study) return res.status(404).json({ error: 'Estudio no encontrado' });

  if (study.round_status !== 'open') {
    return res.status(400).json({ error: 'La ronda o ventana de participación está cerrada.' });
  }

  const { item_id, score, text_response, desirability, impact, confidence, text_contra, selected_options } = req.body as {
    item_id: string;
    score: number | null;
    text_response: string;
    desirability?: number | null;
    impact?: number | null;
    confidence?: number | null;
    text_contra?: string;
    selected_options?: string[];
  };

  const selectedJson = JSON.stringify(
    Array.isArray(selected_options) ? selected_options.map(String) : []
  );

  const activeRound = study.modality === 'realtime' ? 1 : study.current_round;
  const now = new Date().toISOString();

  const existing = db
    .prepare('SELECT * FROM responses WHERE item_id = ? AND panelist_id = ? AND round = ?')
    .get(item_id, panelist.id, activeRound) as ResponseRow | undefined;

  if (existing) {
    db.prepare(`
      UPDATE responses
      SET score = ?, text_response = ?, desirability = ?, impact = ?, confidence = ?, text_contra = ?, selected_options_json = ?, revision_count = revision_count + 1, updated_at = ?
      WHERE id = ?
    `).run(
      score ?? null,
      text_response ?? '',
      desirability ?? null,
      impact ?? null,
      confidence ?? null,
      text_contra ?? '',
      selectedJson,
      now,
      existing.id
    );
  } else {
    db.prepare(`
      INSERT INTO responses (id, study_id, item_id, panelist_id, round, score, text_response, desirability, impact, confidence, text_contra, selected_options_json, revision_count, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
    `).run(
      uid('resp'),
      study.id,
      item_id,
      panelist.id,
      activeRound,
      score ?? null,
      text_response ?? '',
      desirability ?? null,
      impact ?? null,
      confidence ?? null,
      text_contra ?? '',
      selectedJson,
      now
    );
  }

  db.prepare(`
    INSERT INTO response_history (id, study_id, item_id, panelist_id, round, score, text_response, desirability, impact, confidence, text_contra, selected_options_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    uid('hist'),
    study.id,
    item_id,
    panelist.id,
    activeRound,
    score ?? null,
    text_response ?? '',
    desirability ?? null,
    impact ?? null,
    confidence ?? null,
    text_contra ?? '',
    selectedJson,
    now
  );

  broadcastStudyEvent(study.id, 'response_updated', {
    item_id,
    anonymous_code: panelist.anonymous_code,
    updated_at: now,
  });

  triggerBackgroundSync();
  res.json({ ok: true, updated_at: now });
});

// SSE endpoint for Real-Time Delphi & live Moderator dashboard
app.get('/api/studies/:id/events', (req, res) => {
  const studyId = req.params.id;
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('X-Accel-Buffering', 'no');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  if (!sseClients.has(studyId)) {
    sseClients.set(studyId, new Set());
  }
  sseClients.get(studyId)!.add(res);

  res.write(`event: connected\ndata: ${JSON.stringify({ studyId })}\n\n`);

  const keepAlive = setInterval(() => {
    res.write(': ping\n\n');
  }, 25000);

  req.on('close', () => {
    clearInterval(keepAlive);
    sseClients.get(studyId)?.delete(res);
  });
});

// Serve built frontend and start local server only when not running inside Vercel Functions
if (process.env.VERCEL) {
  syncAllToSupabase().catch(() => {});
} else {
  const distPath = path.resolve(process.cwd(), 'dist');
  if (fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3001;
  app.listen(PORT, () => {
    console.log(`DelphiLab API server listening on http://localhost:${PORT}`);
    syncAllToSupabase()
      .then((status) => {
        if (status.connected) {
          console.log(`Supabase sync active (${status.mode})`);
        } else if (status.lastSyncError) {
          console.log(`Supabase sync offline (SQLite local active): ${status.lastSyncError}`);
        }
      })
      .catch(() => {});
  });
}

export default app;
