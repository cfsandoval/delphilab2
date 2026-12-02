import crypto from 'node:crypto';
import { db } from './db.ts';
import { SNAPSHOT_DATA } from './snapshotData.ts';

function uid(prefix: string) {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

export function seedIfEmpty() {
  const row = db.prepare('SELECT COUNT(*) as cnt FROM studies').get() as { cnt: number };
  if (row.cnt > 0) return;

  if (SNAPSHOT_DATA && Array.isArray(SNAPSHOT_DATA.studies) && SNAPSHOT_DATA.studies.length > 0) {
    db.exec('BEGIN');
    try {
      const tableOrder = ['studies', 'panelists', 'items', 'responses', 'response_history'] as const;
      for (const table of tableOrder) {
        const rows = SNAPSHOT_DATA[table] as Array<Record<string, unknown>>;
        if (!Array.isArray(rows) || rows.length === 0) continue;
        for (const r of rows) {
          const cols = Object.keys(r);
          const placeholders = cols.map(() => '?').join(', ');
          const vals = cols.map((c) => r[c] as string | number | null);
          db.prepare(`INSERT OR IGNORE INTO ${table} (${cols.join(', ')}) VALUES (${placeholders})`).run(...vals);
        }
      }
      db.exec('COMMIT');
      return;
    } catch (err) {
      db.exec('ROLLBACK');
      console.error('Snapshot seed failed, falling back to default seed:', err);
    }
  }

  const now = new Date().toISOString();
  const likert5Labels = JSON.stringify({
    1: 'Nada relevante / Total desacuerdo',
    2: 'Poco relevante / Desacuerdo',
    3: 'Moderadamente relevante / Neutral',
    4: 'Muy relevante / De acuerdo',
    5: 'Crítico / Total acuerdo',
  });

  // =========================================================================
  // ESTUDIO 1: DELPHI TRADICIONAL (CLÁSICO, EN RONDA 2 ABIERTA)
  // Basado en el ejemplo de research-methodology.net/delphi-method/
  // =========================================================================
  const tradId = 'study_trad_supply_ai';
  db.prepare(`
    INSERT INTO studies (
      id, title, description, research_question, modality, variant,
      expert_criteria, target_panel_size, max_rounds, current_round, round_status,
      consensus_rule_type, consensus_threshold_pct, consensus_max_iqr, stopping_rule,
      scale_type, scale_labels_json, deadline, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    tradId,
    'Competencias Críticas en Cadena de Suministro ante la IA (2026–2030)',
    'Estudio Delphi tradicional en 3 rondas para identificar y priorizar las competencias estratégicas que requerirán los directores de cadena de suministro frente a la adopción acelerada de inteligencia artificial.',
    '¿Qué competencias técnicas, analíticas y de gobernanza serán indispensables para los líderes de cadena de suministro en 2030?',
    'traditional',
    'classical',
    'Mínimo 8 años de experiencia directiva en logística/supply chain, investigación académica publicada en operaciones o liderazgo de transformación digital con IA.',
    6,
    3,
    2,
    'open',
    'combined',
    75,
    1.0,
    'El estudio concluirá al alcanzar ≥75% de acuerdo (valores 4–5) con IQR ≤ 1.0 en los ítems clave, estabilidad ≥80% entre rondas o al completar la Ronda 3.',
    'likert5',
    likert5Labels,
    '2026-12-20',
    now
  );

  const tradPanelists = [
    { id: uid('pan'), code: 'EXP-01', name: 'Dra. Elena Vargas', email: 'e.vargas@univ.edu', profile: 'Investigadora Senior en Operaciones e IA (14 años)', token: 'trad-exp-01', group: 'Academia', years: 14 },
    { id: uid('pan'), code: 'EXP-02', name: 'Ing. Marcos Silva', email: 'msilva@logiglobal.com', profile: 'VP de Cadena de Suministro Global (16 años)', token: 'trad-exp-02', group: 'Industria', years: 16 },
    { id: uid('pan'), code: 'EXP-03', name: 'Lic. Sofía Mendoza', email: 'smendoza@retailcorp.com', profile: 'Directora de Planeación de Demanda (11 años)', token: 'trad-exp-03', group: 'Industria', years: 11 },
    { id: uid('pan'), code: 'EXP-04', name: 'Dr. Javier Ortega', email: 'jortega@techsupply.io', profile: 'Arquitecto de Gemelos Digitales y ML (9 años)', token: 'trad-exp-04', group: 'Tecnología', years: 9 },
    { id: uid('pan'), code: 'EXP-05', name: 'Mtra. Camila Rojas', email: 'crojas@puertohub.org', profile: 'Gerente de Riesgos y Resiliencia Logística (12 años)', token: 'trad-exp-05', group: 'Industria', years: 12 },
    { id: uid('pan'), code: 'EXP-06', name: 'Ing. Andrés León', email: 'aleon@consultora.net', profile: 'Consultor Internacional en Automatización (15 años)', token: 'trad-exp-06', group: 'Consultoría', years: 15 },
  ];

  const insertPan = db.prepare(`
    INSERT INTO panelists (id, study_id, anonymous_code, name, email, expertise_profile, access_token, invited_at, stakeholder_group, years_experience)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const p of tradPanelists) {
    insertPan.run(p.id, tradId, p.code, p.name, p.email, p.profile, p.token, now, p.group, p.years);
  }

  const tradItems = [
    {
      id: 'item_trad_r1_open',
      round_introduced: 1,
      item_type: 'open_ended',
      category: 'Exploración Ronda 1',
      prompt: 'Mencione las 2 principales brechas de talento o competencias que observa hoy ante la integración de IA en cadenas de suministro.',
      description: 'Pregunta abierta de la fase exploratoria clásica (Ronda 1) utilizada para sintetizar los ítems de la Ronda 2.',
      sort_order: 1,
    },
    {
      id: 'item_trad_1',
      round_introduced: 1,
      item_type: 'rating',
      category: 'Gobernanza y Ética',
      prompt: 'Auditoría algorítmica y supervisión humana de decisiones automatizadas de inventario y compras.',
      description: 'Capacidad de validar sesgos, explicar recomendaciones de modelos y establecer límites de autonomía.',
      sort_order: 2,
    },
    {
      id: 'item_trad_2',
      round_introduced: 1,
      item_type: 'rating',
      category: 'Analítica Avanzada',
      prompt: 'Diseño e interpretación de modelos predictivos de disrupción y gemelos digitales de red.',
      description: 'Uso de simulación estocástica y aprendizaje automático para escenarios de estrés geopolítico y climático.',
      sort_order: 3,
    },
    {
      id: 'item_trad_3',
      round_introduced: 1,
      item_type: 'rating',
      category: 'Gestión del Cambio',
      prompt: 'Rediseño de flujos colaborativos humano-IA y capacitación continua de equipos operativos.',
      description: 'Liderazgo organizacional para superar la resistencia al cambio y redefinir roles en almacén y planificación.',
      sort_order: 4,
    },
    {
      id: 'item_trad_4',
      round_introduced: 2,
      item_type: 'rating',
      category: 'Ciberseguridad (Emergente R1)',
      prompt: 'Resiliencia cibernética y protección de datos compartidos en ecosistemas de proveedores conectados por IA.',
      description: 'Ítem sintetizado a partir de las respuestas abiertas de la Ronda 1.',
      sort_order: 5,
    },
  ];

  const insertItem = db.prepare(`
    INSERT INTO items (id, study_id, round_introduced, item_type, category, prompt, description, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const it of tradItems) {
    insertItem.run(it.id, tradId, it.round_introduced, it.item_type, it.category, it.prompt, it.description, it.sort_order);
  }

  const insertResp = db.prepare(`
    INSERT INTO responses (id, study_id, item_id, panelist_id, round, score, text_response, revision_count, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertHist = db.prepare(`
    INSERT INTO response_history (id, study_id, item_id, panelist_id, round, score, text_response, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  // Ronda 1 responses (all 6 panelists)
  const r1OpenTexts = [
    'Falta comprensión de límites probabilísticos de los modelos y excesiva confianza en cajas negras; además preocupa la exposición de datos con proveedores.',
    'La brecha mayor es traducir métricas de ML a decisiones de flujo de caja y nivel de servicio, más la seguridad en APIs de proveedores.',
    'Resistencia cultural de planificadores senior y ausencia de protocolos claros cuando la IA falla ante eventos extremos.',
    'Calidad de datos maestros deficiente y nula capacidad de auditoría sobre modelos generativos en compras.',
    'Subestimación de riesgos cibernéticos en redes conectadas y falta de gobernanza contractual con proveedores de software.',
    'Falta de alfabetización estadística en mandos medios para cuestionar pronósticos automatizados.',
  ];
  tradPanelists.forEach((p, idx) => {
    insertResp.run(uid('resp'), tradId, 'item_trad_r1_open', p.id, 1, null, r1OpenTexts[idx], 0, now);
  });

  const r1Scores: Record<string, Array<{ score: number; text: string }>> = {
    item_trad_1: [
      { score: 5, text: 'Indispensable para evitar errores sistemáticos de sobrecompra.' },
      { score: 4, text: 'Muy importante, especialmente en contratos automatizados.' },
      { score: 5, text: 'Sin trazabilidad no habrá adopción regulatoria.' },
      { score: 3, text: 'Útil, pero la prioridad inmediata es la calidad del dato base.' },
      { score: 4, text: 'Clave para gestión de riesgos corporativos.' },
      { score: 4, text: 'Necesaria en decisiones de alto impacto financiero.' },
    ],
    item_trad_2: [
      { score: 5, text: 'Los gemelos digitales ya son el estándar en redes complejas.' },
      { score: 5, text: 'Vital para simular cierres portuarios y disrupciones.' },
      { score: 4, text: 'Alta relevancia si se integra con ERP actuales.' },
      { score: 5, text: 'Diferenciador competitivo directo.' },
      { score: 4, text: 'Importante, aunque costoso para pymes.' },
      { score: 2, text: 'Sobrevalorado: muchas empresas aún no dominan pronósticos básicos.' },
    ],
    item_trad_3: [
      { score: 4, text: 'La tecnología fracasa sin adopción del equipo operativo.' },
      { score: 3, text: 'Relevante, pero secundario frente a capacidades técnicas.' },
      { score: 5, text: 'Es el cuello de botella real en nuestra operación.' },
      { score: 3, text: 'Importante en fases de despliegue.' },
      { score: 4, text: 'Necesario para retener talento.' },
      { score: 5, text: 'Factor crítico de éxito en cualquier transformación.' },
    ],
  };

  for (const [itemId, arr] of Object.entries(r1Scores)) {
    arr.forEach((entry, idx) => {
      const p = tradPanelists[idx];
      insertResp.run(uid('resp'), tradId, itemId, p.id, 1, entry.score, entry.text, 0, now);
      insertHist.run(uid('hist'), tradId, itemId, p.id, 1, entry.score, entry.text, now);
    });
  }

  // Ronda 2 responses (first 4 panelists already responded; EXP-05 & EXP-06 pending so user can test!)
  const r2Scores: Record<string, Array<{ score: number; text: string }>> = {
    item_trad_1: [
      { score: 5, text: 'Mantengo mi postura: la auditoría algorítmica es innegociable.' },
      { score: 5, text: 'Ajusto al alza tras ver el consenso sobre riesgo regulatorio.' },
      { score: 5, text: 'Ratifico puntaje máximo.' },
      { score: 4, text: 'Subo a 4 coincidiendo con la mayoría en que gobernanza y dato van juntos.' },
    ],
    item_trad_2: [
      { score: 5, text: 'Ratifico: indispensable en cadenas globales.' },
      { score: 5, text: 'Mantengo 5; la simulación de escenarios evita pérdidas millonarias.' },
      { score: 4, text: 'Mantengo 4 por la curva de madurez requerida.' },
      { score: 5, text: 'Mantengo 5.' },
    ],
    item_trad_3: [
      { score: 4, text: 'Mantengo 4.' },
      { score: 4, text: 'Subo a 4 al considerar los argumentos sobre resistencia en planta.' },
      { score: 5, text: 'Ratifico 5.' },
      { score: 4, text: 'Subo a 4; sin adopción humana el modelo no genera valor.' },
    ],
    item_trad_4: [
      { score: 5, text: 'Excelente incorporación desde Ronda 1; un ataque paraliza toda la red.' },
      { score: 5, text: 'Prioridad absoluta en ecosistemas multi-proveedor.' },
      { score: 4, text: 'Muy relevante para compartir demanda en tiempo real.' },
      { score: 5, text: 'Crítico en arquitecturas cloud conectadas.' },
    ],
  };

  for (const [itemId, arr] of Object.entries(r2Scores)) {
    arr.forEach((entry, idx) => {
      const p = tradPanelists[idx];
      insertResp.run(uid('resp'), tradId, itemId, p.id, 2, entry.score, entry.text, 0, now);
      insertHist.run(uid('hist'), tradId, itemId, p.id, 2, entry.score, entry.text, now);
    });
  }

  // =========================================================================
  // ESTUDIO 2: REAL-TIME DELPHI (SIN RONDAS, CONSENSO EN VIVO)
  // =========================================================================
  const rtId = 'study_rt_health_ai';
  db.prepare(`
    INSERT INTO studies (
      id, title, description, research_question, modality, variant,
      expert_criteria, target_panel_size, max_rounds, current_round, round_status,
      consensus_rule_type, consensus_threshold_pct, consensus_max_iqr, stopping_rule,
      scale_type, scale_labels_json, deadline, created_at,
      enable_multidim, randomize_items, framework_name
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    rtId,
    'Priorización de Gobernanza de IA en Salud Pública',
    'Estudio Real-Time Delphi (sin rondas secuenciales) con evaluación multidimensional (Relevancia, Deseabilidad, Impacto y Confianza) según Beiderbeck et al. (2021).',
    '¿Qué mecanismos de gobernanza deben ser obligatorios antes de desplegar sistemas de IA diagnóstica en hospitales públicos?',
    'realtime',
    'modified',
    'Especialistas en salud pública, bioética clínica, ciencia de datos médicos o regulación sanitaria con al menos 5 años de trayectoria.',
    5,
    1,
    1,
    'open',
    'combined',
    80,
    1.0,
    'Ventana continua activa hasta la fecha de cierre o hasta estabilizar ≥80% de acuerdo con IQR ≤ 1.0 en todos los criterios.',
    'likert5',
    likert5Labels,
    '2026-12-15',
    now,
    1,
    0,
    'Marco REEST / Gobernanza Clínica'
  );

  const rtPanelists = [
    { id: uid('pan'), code: 'EXP-01', name: 'Dr. Mateo Herrera', email: 'mherrera@salud.gob', profile: 'Epidemiólogo y Director de Salud Digital', token: 'rt-exp-01', group: 'Regulador / Gobierno', years: 12 },
    { id: uid('pan'), code: 'EXP-02', name: 'Dra. Lucía Benítez', email: 'lbenitez@bioetica.org', profile: 'Bioeticista Clínica Hospitalaria', token: 'rt-exp-02', group: 'Academia / Bioética', years: 10 },
    { id: uid('pan'), code: 'EXP-03', name: 'Ing. Pablo Navarro', email: 'pnavarro@medai.lab', profile: 'Científico de Datos Biomédicos', token: 'rt-exp-03', group: 'Tecnología', years: 8 },
    { id: uid('pan'), code: 'EXP-04', name: 'Abg. Valeria Cruz', email: 'vcruz@regula.org', profile: 'Especialista en Regulación Sanitaria', token: 'rt-exp-04', group: 'Regulador / Gobierno', years: 11 },
    { id: uid('pan'), code: 'EXP-05', name: 'Dra. Nora Paredes', email: 'nparedes@clinica.edu', profile: 'Jefa de Diagnóstico por Imágenes', token: 'rt-exp-05', group: 'Clínica', years: 15 },
  ];

  for (const p of rtPanelists) {
    insertPan.run(p.id, rtId, p.code, p.name, p.email, p.profile, p.token, now, p.group, p.years);
  }

  const rtItems = [
    {
      id: 'item_rt_1',
      category: 'Validación Clínica',
      prompt: 'Validación prospectiva multicéntrica con población local antes de uso clínico rutinario.',
      description: 'Evitar sesgos de generalización cuando los modelos fueron entrenados en cohortes extranjeras.',
      pro_args: 'Garantiza equidad diagnóstica en subpoblaciones locales y reduce errores clínicos.',
      contra_args: 'Puede retrasar 12–18 meses la adopción de herramientas útiles en hospitales rurales.',
      sort_order: 1,
    },
    {
      id: 'item_rt_2',
      category: 'Transparencia',
      prompt: 'Explicabilidad comprensible para el médico tratante en cada alerta o recomendación diagnóstica.',
      description: 'El profesional debe visualizar las variables o regiones que sustentan la sugerencia del sistema.',
      pro_args: 'Facilita el juicio clínico informado y la auditoría de falsos positivos.',
      contra_args: 'Explicaciones post-hoc pueden dar una falsa sensación de certeza causal.',
      sort_order: 2,
    },
    {
      id: 'item_rt_3',
      category: 'Vigilancia Post-Mercado',
      prompt: 'Monitoreo continuo de deriva de datos (data drift) con reportes trimestrales públicos.',
      description: 'Detección temprana de degradación de desempeño por cambios demográficos o de equipamiento.',
      pro_args: 'Permite recalibración proactiva antes de que ocurran daños a pacientes.',
      contra_args: 'Exige infraestructura de telemetría y personal técnico escaso en hospitales públicos.',
      sort_order: 3,
    },
    {
      id: 'item_rt_4',
      category: 'Responsabilidad Legal',
      prompt: 'Cláusula explícita de responsabilidad compartida entre fabricante e institución de salud.',
      description: 'Definición clara de atribución ante eventos adversos asistidos por sistemas algorítmicos.',
      pro_args: 'Evita que toda la responsabilidad recaiga en el médico tratante.',
      contra_args: 'Puede desincentivar a proveedores pequeños por costos de aseguramiento.',
      sort_order: 4,
    },
  ];

  const insertRtItem = db.prepare(`
    INSERT INTO items (id, study_id, round_introduced, item_type, category, prompt, description, sort_order, pro_args, contra_args)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const it of rtItems) {
    insertRtItem.run(it.id, rtId, 1, 'rating', it.category, it.prompt, it.description, it.sort_order, it.pro_args, it.contra_args);
  }

  const insertRtResp = db.prepare(`
    INSERT INTO responses (id, study_id, item_id, panelist_id, round, score, text_response, desirability, impact, confidence, text_contra, revision_count, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const rtScores: Record<string, Array<{ score: number; des: number; imp: number; conf: number; text: string; contra: string }>> = {
    item_rt_1: [
      { score: 5, des: 5, imp: 5, conf: 5, text: 'Esencial: las diferencias epidemiológicas invalidan modelos importados sin calibración.', contra: 'Requiere financiamiento público para ensayos multicéntricos.' },
      { score: 5, des: 5, imp: 5, conf: 4, text: 'Principio ético básico de no maleficencia.', contra: '' },
      { score: 4, des: 4, imp: 4, conf: 5, text: 'Necesario, aunque debe tener vías rápidas para enfermedades raras.', contra: 'Riesgo de burocratización excesiva.' },
      { score: 5, des: 5, imp: 5, conf: 4, text: 'Requisito regulatorio mínimo.', contra: '' },
    ],
    item_rt_2: [
      { score: 4, des: 5, imp: 4, conf: 4, text: 'Importante para la confianza clínica.', contra: '' },
      { score: 5, des: 5, imp: 4, conf: 5, text: 'Sin explicabilidad no hay consentimiento informado válido.', contra: '' },
      { score: 3, des: 4, imp: 3, conf: 5, text: 'En modelos profundos la explicabilidad post-hoc puede ser engañosa; prefiero validación empírica.', contra: 'Puede reducir precisión si se fuerzan modelos lineales.' },
      { score: 4, des: 4, imp: 4, conf: 3, text: 'Necesario para trazabilidad clínica.', contra: '' },
    ],
    item_rt_3: [
      { score: 5, des: 5, imp: 5, conf: 4, text: 'Los equipos hospitalarios cambian y los modelos se degradan rápido.', contra: '' },
      { score: 4, des: 4, imp: 4, conf: 3, text: 'Aporta transparencia pública.', contra: '' },
      { score: 5, des: 5, imp: 5, conf: 5, text: 'Crítico desde el punto de vista técnico.', contra: 'Alto costo de mantenimiento continuo.' },
      { score: 5, des: 5, imp: 4, conf: 4, text: 'Debería ser obligatorio para mantener la licencia sanitaria.', contra: '' },
    ],
    item_rt_4: [
      { score: 2, des: 3, imp: 4, conf: 4, text: 'Difícil de aplicar en contratos públicos estándar.', contra: 'Puede frenar licitaciones de IA.' },
      { score: 5, des: 5, imp: 5, conf: 4, text: 'Protege al paciente de vacíos legales.', contra: '' },
      { score: 2, des: 2, imp: 3, conf: 5, text: 'El fabricante no controla el uso clínico final ni la calidad del dato hospitalario.', contra: 'Desincentiva innovación local.' },
      { score: 5, des: 5, imp: 5, conf: 5, text: 'Imprescindible: hoy toda la carga recae injustamente en el médico.', contra: '' },
    ],
  };

  for (const [itemId, arr] of Object.entries(rtScores)) {
    arr.forEach((entry, idx) => {
      const p = rtPanelists[idx];
      insertRtResp.run(uid('resp'), rtId, itemId, p.id, 1, entry.score, entry.text, entry.des, entry.imp, entry.conf, entry.contra, 0, now);
      insertHist.run(uid('hist'), rtId, itemId, p.id, 1, entry.score, entry.text, now);
    });
  }
}
