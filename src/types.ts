export type Modality = 'traditional' | 'realtime';
export type Variant = 'classical' | 'modified';
export type RoundStatus = 'draft' | 'open' | 'closed' | 'completed';
export type ConsensusRuleType = 'percentage_top2' | 'iqr' | 'combined';
export type ScaleType = 'likert5' | 'likert7';

export interface ChoiceStats {
  n: number;
  optionCounts: Record<string, number>;
  optionPcts: Record<string, number>;
  topOption: string | null;
}

export interface ConceptCluster {
  label: string;
  count: number;
  sources: string[];
  excerpt: string;
}

export interface StakeholderStat {
  group: string;
  n: number;
  mean: number;
  median: number;
}

export interface ItemStats {
  n: number;
  mean: number | null;
  median: number | null;
  mode: number | null;
  modeFrequencyPct: number | null;
  q1: number | null;
  q3: number | null;
  iqr: number | null;
  sd: number | null;
  agreementPct: number | null;
  distribution: Record<number, number>;
  consensusReached: boolean;
  stabilityPct: number | null;
  bipolarityDetected: boolean;
  bipolarityDetail: string | null;
  outlierCount: number;
  iqrWithoutOutliers: number | null;
  desirabilityMean: number | null;
  impactMean: number | null;
  confidenceMean: number | null;
  desirabilityBiasCorr: number | null;
  stakeholderBreakdown: StakeholderStat[];
}

export interface StudySummary {
  id: string;
  title: string;
  description: string;
  modality: Modality;
  variant: Variant;
  current_round: number;
  max_rounds: number;
  round_status: RoundStatus;
  scale_type: ScaleType;
  panelistCount: number;
  target_panel_size: number;
  ratingItemCount: number;
  consensusCount: number;
  participation: { responded: number; total: number; ratePct: number };
  deadline: string | null;
  created_at: string;
}

export interface Panelist {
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
  last_emailed_at?: string | null;
  email_count?: number;
}

export interface EmailLogEntry {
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

export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  username: string;
  has_password: boolean;
  from_name: string;
  from_email: string;
  configured: boolean;
}

export interface RationaleEntry {
  panelist_id: string;
  anonymous_code: string;
  stakeholder_group: string;
  score: number | null;
  desirability?: number | null;
  impact?: number | null;
  confidence?: number | null;
  selected_options?: string[];
  text_response: string;
  text_contra?: string;
  revision_count: number;
  updated_at: string;
}

export interface StudyItem {
  id: string;
  study_id: string;
  round_introduced: number;
  item_type: 'rating' | 'open_ended' | 'multiple_choice';
  category: string;
  prompt: string;
  description: string;
  sort_order: number;
  pro_args?: string;
  contra_args?: string;
  options?: string[];
  allow_multiple?: boolean;
  roundsData: Record<number, { stats: ItemStats; choiceStats?: ChoiceStats; rationales: RationaleEntry[] }>;
  currentStats: ItemStats | null;
  currentChoiceStats?: ChoiceStats | null;
}

export interface StudyDetail {
  id: string;
  title: string;
  description: string;
  research_question: string;
  modality: Modality;
  variant: Variant;
  expert_criteria: string;
  target_panel_size: number;
  max_rounds: number;
  current_round: number;
  round_status: RoundStatus;
  consensus_rule_type: ConsensusRuleType;
  consensus_threshold_pct: number;
  consensus_max_iqr: number;
  stopping_rule: string;
  scale_type: ScaleType;
  scale_labels: Record<string, string>;
  deadline: string | null;
  created_at: string;
  enable_multidim: number;
  randomize_items: number;
  framework_name: string;
  email_subject_template: string;
  email_body_template: string;
  panelists: Panelist[];
  items: StudyItem[];
  participationByRound: Record<number, { responded: number; total: number; ratePct: number }>;
  emailLogs: EmailLogEntry[];
}

export interface PortalItem {
  id: string;
  study_id: string;
  round_introduced: number;
  item_type: 'rating' | 'open_ended' | 'multiple_choice';
  category: string;
  prompt: string;
  description: string;
  pro_args?: string;
  contra_args?: string;
  options?: string[];
  allow_multiple?: boolean;
  myCurrent: {
    score: number | null;
    desirability?: number | null;
    impact?: number | null;
    confidence?: number | null;
    selected_options?: string[];
    text_response: string;
    text_contra?: string;
    revision_count: number;
    updated_at: string;
  } | null;
  myPrevious: {
    score: number | null;
    selected_options?: string[];
    text_response: string;
  } | null;
  feedback: {
    sourceRound: number;
    stats: ItemStats;
    choiceStats?: ChoiceStats;
    peerRationales: Array<{
      anonymous_code: string;
      score: number | null;
      selected_options?: string[];
      text_response: string;
      text_contra?: string;
    }>;
  } | null;
}

export interface PortalData {
  study: {
    id: string;
    title: string;
    description: string;
    research_question: string;
    modality: Modality;
    variant: Variant;
    current_round: number;
    max_rounds: number;
    round_status: RoundStatus;
    consensus_threshold_pct: number;
    consensus_max_iqr: number;
    scale_type: ScaleType;
    scale_labels: Record<string, string>;
    deadline: string | null;
    enable_multidim: number;
    randomize_items: number;
    framework_name: string;
  };
  panelist: {
    id: string;
    anonymous_code: string;
    expertise_profile: string;
    stakeholder_group: string;
  };
  items: PortalItem[];
}
