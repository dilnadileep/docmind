export interface RecentDocumentSummary {
  id: string;
  title: string;
  status: 'processing' | 'ready' | 'failed';
  created_at: string;
}

export interface RecentConversationSummary {
  id: string;
  document_id: string;
  document_title: string;
  title: string | null;
  created_at: string;
}

export interface DashboardSummary {
  total_documents: number;
  ready_documents: number;
  processing_documents: number;
  failed_documents: number;
  total_conversations: number;
  total_questions: number;
  last_upload_at: string | null;
  recent_documents: ReadonlyArray<RecentDocumentSummary>;
  recent_conversations: ReadonlyArray<RecentConversationSummary>;
}
