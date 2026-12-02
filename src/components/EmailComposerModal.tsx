import React, { useEffect, useState } from 'react';
import {
  X,
  Mail,
  Send,
  Settings,
  History,
  Save,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Users,
} from 'lucide-react';
import type { SmtpConfig, StudyDetail } from '../types';

interface Props {
  study: StudyDetail;
  initialTarget: 'all' | string;
  initialTab?: 'compose' | 'smtp' | 'history';
  onClose: () => void;
  onUpdated: (updatedStudy: StudyDetail) => void;
}

const PLACEHOLDERS = [
  'nombre',
  'enlace_acceso',
  'codigo_anonimo',
  'token',
  'titulo_estudio',
  'modalidad',
  'ronda_actual',
  'fecha_limite',
];

function renderPreview(
  tpl: string,
  study: StudyDetail,
  p: StudyDetail['panelists'][number] | undefined
) {
  if (!p) return tpl;
  const vars: Record<string, string> = {
    nombre: p.name,
    codigo_anonimo: p.anonymous_code,
    enlace_acceso: `${window.location.origin}/?token=${p.access_token}`,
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
  let out = tpl;
  for (const [k, v] of Object.entries(vars)) {
    out = out.split(`{{${k}}}`).join(v);
  }
  return out;
}

export const EmailComposerModal: React.FC<Props> = ({
  study,
  initialTarget,
  initialTab = 'compose',
  onClose,
  onUpdated,
}) => {
  const [tab, setTab] = useState<'compose' | 'smtp' | 'history'>(initialTab);
  const [targetMode, setTargetMode] = useState<'all' | 'pending' | string>(initialTarget);
  const [subjectTpl, setSubjectTpl] = useState(study.email_subject_template);
  const [bodyTpl, setBodyTpl] = useState(study.email_body_template);
  const [savingTpl, setSavingTpl] = useState(false);
  const [tplSaved, setTplSaved] = useState(false);

  const [sending, setSending] = useState(false);
  const [sendResult, setSendResult] = useState<{
    ok: boolean;
    message: string;
    deliveryMode?: string;
  } | null>(null);

  // SMTP config state
  const [smtp, setSmtp] = useState<SmtpConfig | null>(null);
  const [smtpHost, setSmtpHost] = useState('');
  const [smtpPort, setSmtpPort] = useState(587);
  const [smtpSecure, setSmtpSecure] = useState(false);
  const [smtpUser, setSmtpUser] = useState('');
  const [smtpPass, setSmtpPass] = useState('');
  const [fromName, setFromName] = useState('Plataforma Delphilab');
  const [fromEmail, setFromEmail] = useState('');
  const [savingSmtp, setSavingSmtp] = useState(false);
  const [smtpSaved, setSmtpSaved] = useState(false);

  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/smtp-config')
      .then((r) => r.json())
      .then((cfg: SmtpConfig) => {
        setSmtp(cfg);
        setSmtpHost(cfg.host);
        setSmtpPort(cfg.port);
        setSmtpSecure(cfg.secure);
        setSmtpUser(cfg.username);
        setFromName(cfg.from_name);
        setFromEmail(cfg.from_email);
      })
      .catch(() => {});
  }, []);

  const panelistsWithEmail = study.panelists.filter((p) => p.email.trim().length > 0);
  const singlePanelist =
    targetMode !== 'all' && targetMode !== 'pending'
      ? study.panelists.find((p) => p.id === targetMode)
      : undefined;

  const previewPanelist = singlePanelist ?? panelistsWithEmail[0] ?? study.panelists[0];
  const renderedSubject = renderPreview(subjectTpl, study, previewPanelist);
  const renderedBody = renderPreview(bodyTpl, study, previewPanelist);

  const handleSaveTemplate = async () => {
    setSavingTpl(true);
    try {
      const res = await fetch(`/api/studies/${study.id}/email-template`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email_subject_template: subjectTpl,
          email_body_template: bodyTpl,
        }),
      });
      if (res.ok) {
        const updated: StudyDetail = await res.json();
        onUpdated(updated);
        setTplSaved(true);
        setTimeout(() => setTplSaved(false), 2500);
      }
    } finally {
      setSavingTpl(false);
    }
  };

  const handleSendEmails = async () => {
    setSending(true);
    setSendResult(null);
    try {
      const payloadTarget =
        targetMode === 'all' || targetMode === 'pending' ? targetMode : [targetMode];
      const res = await fetch(`/api/studies/${study.id}/send-emails`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target: payloadTarget,
          subject_template: subjectTpl,
          body_template: bodyTpl,
          save_template: true,
          base_url: window.location.origin,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setSendResult({ ok: false, message: json.error || 'Error al enviar correos.' });
      } else {
        onUpdated(json.study);
        const modeText =
          json.deliveryMode === 'smtp'
            ? `Enviados ${json.sentCount} correo(s) vía SMTP${json.failedCount > 0 ? ` (${json.failedCount} fallidos)` : ''}.`
            : `Registrados ${json.sentCount} correo(s) personalizados en la bandeja local (SMTP no configurado aún).`;
        setSendResult({ ok: true, message: modeText, deliveryMode: json.deliveryMode });
      }
    } finally {
      setSending(false);
    }
  };

  const handleSaveSmtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSmtp(true);
    try {
      const res = await fetch('/api/smtp-config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          host: smtpHost,
          port: smtpPort,
          secure: smtpSecure,
          username: smtpUser,
          password: smtpPass,
          keep_existing_password: true,
          from_name: fromName,
          from_email: fromEmail,
        }),
      });
      if (res.ok) {
        const cfg: SmtpConfig = await res.json();
        setSmtp(cfg);
        setSmtpPass('');
        setSmtpSaved(true);
        setTimeout(() => setSmtpSaved(false), 2500);
      }
    } finally {
      setSavingSmtp(false);
    }
  };

  const mailtoUrl =
    singlePanelist && singlePanelist.email
      ? `mailto:${encodeURIComponent(singlePanelist.email)}?subject=${encodeURIComponent(
          renderedSubject
        )}&body=${encodeURIComponent(renderedBody)}`
      : null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-indigo-700 text-xs font-bold uppercase tracking-wider">
              <Mail className="w-4 h-4" /> Invitaciones por Correo a Expertos
            </div>
            <h2 className="text-lg font-bold text-slate-900 mt-0.5">{study.title}</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-6 pt-3 border-b border-slate-200 flex gap-2 bg-white">
          {[
            { id: 'compose', label: 'Configurar y Enviar', icon: Send },
            {
              id: 'smtp',
              label: `Servidor SMTP ${smtp?.configured ? '(Activo)' : '(Opcional)'}`,
              icon: Settings,
            },
            {
              id: 'history',
              label: `Historial (${study.emailLogs?.length ?? 0})`,
              icon: History,
            },
          ].map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id as typeof tab)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border-b-2 transition ${
                  active
                    ? 'border-indigo-600 text-indigo-700'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" /> {t.label}
              </button>
            );
          })}
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto space-y-5 text-sm flex-1">
          {tab === 'compose' && (
            <div className="space-y-4">
              {/* Target selector */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5" /> Destinatarios
                  </span>
                  {singlePanelist && (
                    <button
                      type="button"
                      onClick={() => setTargetMode('all')}
                      className="text-xs font-semibold text-indigo-600 hover:underline"
                    >
                      Cambiar a envío masivo (toda la lista)
                    </button>
                  )}
                </div>

                {singlePanelist ? (
                  <div className="flex items-center gap-2 text-xs bg-white px-3 py-2 rounded-lg border border-slate-200">
                    <span className="px-2 py-0.5 rounded bg-slate-900 text-white font-bold">
                      {singlePanelist.anonymous_code}
                    </span>
                    <span className="font-bold text-slate-900">{singlePanelist.name}</span>
                    <span className="text-slate-500">&lt;{singlePanelist.email || 'sin correo'}&gt;</span>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setTargetMode('all')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                        targetMode === 'all'
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-white text-slate-700 border-slate-300'
                      }`}
                    >
                      Todos los expertos con correo ({panelistsWithEmail.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setTargetMode('pending')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                        targetMode === 'pending'
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-white text-slate-700 border-slate-300'
                      }`}
                    >
                      Solo pendientes de responder en esta ronda
                    </button>
                  </div>
                )}
              </div>

              {/* Template Editor */}
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Asunto del Correo
                  </label>
                  <input
                    value={subjectTpl}
                    onChange={(e) => setSubjectTpl(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs focus:ring-2 focus:ring-indigo-500 outline-hidden"
                  />
                </div>

                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                    <label className="text-xs font-semibold text-slate-700">
                      Cuerpo del Mensaje (se personaliza por cada experto)
                    </label>
                    <div className="flex flex-wrap gap-1">
                      {PLACEHOLDERS.map((ph) => (
                        <button
                          key={ph}
                          type="button"
                          onClick={() => setBodyTpl((prev) => `${prev} {{${ph}}}`)}
                          className="px-1.5 py-0.5 rounded bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-mono"
                          title={`Insertar {{${ph}}}`}
                        >
                          {`{{${ph}}}`}
                        </button>
                      ))}
                    </div>
                  </div>
                  <textarea
                    rows={7}
                    value={bodyTpl}
                    onChange={(e) => setBodyTpl(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono focus:ring-2 focus:ring-indigo-500 outline-hidden"
                  />
                </div>
              </div>

              {/* Live Personalized Preview */}
              {previewPanelist && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-1.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Vista Previa Personalizada (ej. {previewPanelist.anonymous_code} · {previewPanelist.name})
                  </div>
                  <div className="text-xs font-bold text-slate-900">Asunto: {renderedSubject}</div>
                  <pre className="text-xs text-slate-700 whitespace-pre-wrap font-sans bg-white p-3 rounded-lg border border-slate-200 max-h-40 overflow-y-auto">
                    {renderedBody}
                  </pre>
                </div>
              )}

              {sendResult && (
                <div
                  className={`p-3 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
                    sendResult.ok
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-rose-50 border-rose-200 text-rose-900'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {sendResult.ok ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    )}
                    <span>{sendResult.message}</span>
                  </div>
                  {sendResult.deliveryMode === 'simulated' && (
                    <button
                      type="button"
                      onClick={() => setTab('smtp')}
                      className="font-semibold underline text-indigo-700"
                    >
                      Configurar SMTP real →
                    </button>
                  )}
                </div>
              )}

              {/* Actions */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={savingTpl}
                    onClick={handleSaveTemplate}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {tplSaved ? '¡Plantilla Guardada!' : 'Guardar Plantilla'}
                  </button>

                  {mailtoUrl && (
                    <a
                      href={mailtoUrl}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-indigo-200 bg-indigo-50 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                    >
                      <ExternalLink className="w-3.5 h-3.5" /> Abrir en Cliente de Correo
                    </a>
                  )}
                </div>

                <button
                  type="button"
                  disabled={sending || (!singlePanelist && panelistsWithEmail.length === 0) || (singlePanelist && !singlePanelist.email)}
                  onClick={handleSendEmails}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-40"
                >
                  <Send className="w-3.5 h-3.5" />
                  {sending
                    ? 'Enviando...'
                    : singlePanelist
                    ? `Enviar Invitación a ${singlePanelist.anonymous_code}`
                    : targetMode === 'pending'
                    ? 'Enviar Email a Pendientes'
                    : `Enviar Email a Todos (${panelistsWithEmail.length})`}
                </button>
              </div>
            </div>
          )}

          {tab === 'smtp' && (
            <form onSubmit={handleSaveSmtp} className="space-y-4">
              <div className="p-3.5 rounded-xl bg-indigo-50/70 border border-indigo-200 text-xs text-indigo-950">
                Configura un servidor SMTP (ej. Gmail App Password, Outlook, SendGrid, Mailgun o servidor institucional) para despachar correos reales directamente. Si no configuras SMTP, los envíos se registrarán en el historial local y podrás usar <code>mailto:</code> para envíos individuales.
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Servidor SMTP (Host)</label>
                  <input
                    value={smtpHost}
                    onChange={(e) => setSmtpHost(e.target.value)}
                    placeholder="smtp.gmail.com"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Puerto</label>
                  <input
                    type="number"
                    value={smtpPort}
                    onChange={(e) => setSmtpPort(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Usuario SMTP</label>
                  <input
                    value={smtpUser}
                    onChange={(e) => setSmtpUser(e.target.value)}
                    placeholder="investigacion@dominio.org"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Contraseña {smtp?.has_password ? '(guardada — deja vacío para mantener)' : ''}
                  </label>
                  <input
                    type="password"
                    value={smtpPass}
                    onChange={(e) => setSmtpPass(e.target.value)}
                    placeholder={smtp?.has_password ? '••••••••' : 'App Password / Clave'}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                  />
                </div>
                <div className="flex items-end pb-2">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={smtpSecure}
                      onChange={(e) => setSmtpSecure(e.target.checked)}
                    />
                    Usar TLS/SSL directo (puerto 465)
                  </label>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nombre Remitente</label>
                  <input
                    value={fromName}
                    onChange={(e) => setFromName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Correo Remitente (From)</label>
                  <input
                    value={fromEmail}
                    onChange={(e) => setFromEmail(e.target.value)}
                    placeholder="noreply@dominio.org"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                  />
                </div>
              </div>

              <div className="flex justify-end items-center gap-3 pt-2 border-t border-slate-200">
                {smtpSaved && (
                  <span className="text-xs font-semibold text-emerald-700">✓ Configuración SMTP guardada</span>
                )}
                <button
                  type="submit"
                  disabled={savingSmtp}
                  className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-indigo-600"
                >
                  {savingSmtp ? 'Guardando...' : 'Guardar Configuración SMTP'}
                </button>
              </div>
            </form>
          )}

          {tab === 'history' && (
            <div className="space-y-2.5">
              {(!study.emailLogs || study.emailLogs.length === 0) ? (
                <div className="text-center py-8 text-xs text-slate-500">
                  Aún no se han enviado invitaciones por correo en este estudio.
                </div>
              ) : (
                study.emailLogs.map((log) => (
                  <div key={log.id} className="border border-slate-200 rounded-xl p-3 text-xs space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-bold text-slate-900">{log.recipient_name}</span>{' '}
                        <span className="text-slate-500">&lt;{log.recipient_email}&gt;</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            log.status === 'sent'
                              ? 'bg-emerald-100 text-emerald-800'
                              : log.status === 'failed'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-indigo-50 text-indigo-700'
                          }`}
                        >
                          {log.delivery_mode === 'smtp'
                            ? log.status === 'sent'
                              ? 'SMTP Enviado'
                              : 'SMTP Fallido'
                            : 'Bandeja Local'}
                        </span>
                        <span className="text-slate-400">
                          {new Date(log.sent_at).toLocaleString()}
                        </span>
                      </div>
                    </div>
                    <div className="font-medium text-slate-800">{log.subject}</div>
                    {log.error_message && (
                      <div className="text-rose-700 bg-rose-50 px-2 py-1 rounded">{log.error_message}</div>
                    )}
                    <button
                      type="button"
                      onClick={() => setExpandedLogId(expandedLogId === log.id ? null : log.id)}
                      className="text-indigo-600 hover:underline text-[11px] font-semibold"
                    >
                      {expandedLogId === log.id ? 'Ocultar contenido' : 'Ver mensaje completo'}
                    </button>
                    {expandedLogId === log.id && (
                      <pre className="whitespace-pre-wrap font-sans text-slate-600 bg-slate-50 p-2.5 rounded-lg border border-slate-200 mt-1">
                        {log.body}
                      </pre>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
