import { pgTable, check, uuid, timestamp, text, index, foreignKey, unique, jsonb, integer, pgSchema, uniqueIndex, boolean, primaryKey } from "drizzle-orm/pg-core"
import { sql } from "drizzle-orm"

export const neonAuth = pgSchema("neon_auth");


export const pendingFileDeletions = pgTable("pending_file_deletions", {
	documentId: uuid("document_id").primaryKey().notNull(),
	queuedAt: timestamp("queued_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	storage: text().default('local').notNull(),
	providerId: uuid("provider_id"),
	clientId: uuid("client_id"),
}, (table) => [
	check("pending_file_deletions_storage_check", sql`storage = ANY (ARRAY['local'::text, 'blob'::text])`),
]);

export const aiConversations = pgTable("ai_conversations", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	providerId: uuid("provider_id").notNull(),
	clientId: uuid("client_id").notNull(),
	coordinatorRunId: text("coordinator_run_id"),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("ai_conversations_owner").using("btree", table.providerId.asc().nullsLast().op("uuid_ops"), table.clientId.asc().nullsLast().op("timestamptz_ops"), table.updatedAt.desc().nullsFirst().op("uuid_ops")),
	foreignKey({
			columns: [table.providerId, table.clientId],
			foreignColumns: [clients.id, clients.providerId],
			name: "ai_conversations_provider_id_client_id_fkey"
		}).onDelete("cascade"),
]);

export const schemaMigrations = pgTable("schema_migrations", {
	name: text().primaryKey().notNull(),
	checksum: text().notNull(),
	appliedAt: timestamp("applied_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
});

export const administrators = pgTable("administrators", {
	id: uuid().primaryKey().notNull(),
}, (table) => [
	foreignKey({
			columns: [table.id],
			foreignColumns: [providers.id],
			name: "administrators_id_fkey"
		}).onDelete("cascade"),
]);

export const clients = pgTable("clients", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	providerId: uuid("provider_id").notNull(),
	displayName: text("display_name"),
	context: jsonb().default({}).notNull(),
}, (table) => [
	index("clients_by_provider").using("btree", table.providerId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.providerId],
			foreignColumns: [providers.id],
			name: "clients_provider_id_fkey"
		}).onDelete("cascade"),
	unique("clients_provider_id_id_key").on(table.providerId, table.id),
]);

export const resultCorrections = pgTable("result_corrections", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	extractionId: uuid("extraction_id").notNull(),
	observationId: text("observation_id").notNull(),
	correctedBy: uuid("corrected_by").notNull(),
	value: text().notNull(),
	reason: text().notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).default(sql`clock_timestamp()`).notNull(),
}, (table) => [
	index("corrections_by_version").using("btree", table.extractionId.asc().nullsLast().op("timestamptz_ops"), table.createdAt.asc().nullsLast().op("timestamptz_ops")),
	foreignKey({
			columns: [table.correctedBy],
			foreignColumns: [providers.id],
			name: "result_corrections_corrected_by_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.extractionId],
			foreignColumns: [labExtractions.id],
			name: "result_corrections_extraction_id_fkey"
		}).onDelete("cascade"),
	check("result_corrections_reason_check", sql`length(TRIM(BOTH FROM reason)) > 0`),
	check("result_corrections_value_check", sql`length(TRIM(BOTH FROM value)) > 0`),
]);

export const labDocuments = pgTable("lab_documents", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	clientId: uuid("client_id").notNull(),
	uploadedBy: uuid("uploaded_by").notNull(),
	filename: text().notNull(),
	sha256: text().notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	storage: text().default('local').notNull(),
}, (table) => [
	index("documents_by_client").using("btree", table.clientId.asc().nullsLast().op("text_ops"), table.sha256.asc().nullsLast().op("text_ops")),
	foreignKey({
			columns: [table.clientId, table.uploadedBy],
			foreignColumns: [clients.id, clients.providerId],
			name: "lab_documents_uploaded_by_client_id_fkey"
		}).onDelete("cascade"),
	check("lab_documents_sha256_check", sql`length(sha256) = 64`),
	check("lab_documents_storage_check", sql`storage = ANY (ARRAY['local'::text, 'blob'::text])`),
]);

export const labExtractions = pgTable("lab_extractions", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	documentId: uuid("document_id").notNull(),
	version: integer().notNull(),
	status: text().default('processing').notNull(),
	executionId: text("execution_id"),
	result: jsonb(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	foreignKey({
			columns: [table.documentId],
			foreignColumns: [labDocuments.id],
			name: "lab_extractions_document_id_fkey"
		}).onDelete("cascade"),
	unique("lab_extractions_document_id_version_key").on(table.version, table.documentId),
	unique("lab_extractions_execution_id_key").on(table.executionId),
	check("lab_extractions_check", sql`(status = ANY (ARRAY['ready'::text, 'ready_with_issues'::text])) = (result IS NOT NULL)`),
	check("lab_extractions_status_check", sql`status = ANY (ARRAY['processing'::text, 'ready'::text, 'ready_with_issues'::text, 'failed'::text])`),
	check("lab_extractions_version_check", sql`version > 0`),
]);

export const userInNeonAuth = neonAuth.table("user", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	name: text().notNull(),
	email: text().notNull(),
	emailVerified: boolean().notNull(),
	image: text(),
	createdAt: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp({ withTimezone: true, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	role: text(),
	banned: boolean(),
	banReason: text(),
	banExpires: timestamp({ withTimezone: true, mode: 'string' }),
}, (table) => [
	uniqueIndex("local_user_email").using("btree", sql`lower(email)`),
	check("reserved_local_email", sql`((lower(TRIM(BOTH FROM email)) <> 'admin@example.invalid'::text) OR (id = '6732ce05-522d-4cc3-a84f-c40e8478fa16'::uuid)) AND ((lower(TRIM(BOTH FROM email)) <> 'provider@example.invalid'::text) OR (id = 'a4850dec-8e67-47fe-a686-cf9037507078'::uuid)))) NOT VALID`),
]);

export const providers = pgTable("providers", {
	id: uuid().primaryKey().notNull(),
}, (table) => [
	foreignKey({
			columns: [table.id],
			foreignColumns: [userInNeonAuth.id],
			name: "providers_id_fkey"
		}).onDelete("cascade"),
]);

export const developmentIdentities = pgTable("development_identities", {
	role: text().primaryKey().notNull(),
	userId: uuid("user_id").notNull(),
}, (table) => [
	foreignKey({
			columns: [table.userId],
			foreignColumns: [userInNeonAuth.id],
			name: "development_identities_user_id_fkey"
		}).onDelete("cascade"),
	unique("development_identities_user_id_key").on(table.userId),
	check("development_identities_role_check", sql`role = ANY (ARRAY['provider'::text, 'admin'::text])`),
]);

export const accessAudit = pgTable("access_audit", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	ownerId: uuid("owner_id").notNull(),
	operation: text().notNull(),
	recordedAt: timestamp("recorded_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	record: jsonb().notNull(),
}, (table) => [
	foreignKey({
			columns: [table.ownerId],
			foreignColumns: [userInNeonAuth.id],
			name: "access_audit_owner_id_fkey"
		}).onDelete("cascade"),
]);

export const labAudit = pgTable("lab_audit", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	clientId: uuid("client_id").notNull(),
	documentId: uuid("document_id"),
	operation: text().notNull(),
	entityId: uuid("entity_id").notNull(),
	recordedAt: timestamp("recorded_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("lab_audit_client").using("btree", table.clientId.asc().nullsLast().op("uuid_ops")),
	index("lab_audit_document").using("btree", table.documentId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.clientId],
			foreignColumns: [clients.id],
			name: "lab_audit_client_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.documentId],
			foreignColumns: [labDocuments.id],
			name: "lab_audit_document_id_fkey"
		}).onDelete("cascade"),
]);

export const aiResearchJobs = pgTable("ai_research_jobs", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	conversationId: uuid("conversation_id").notNull(),
	messageId: uuid("message_id").notNull(),
	question: text().notNull(),
	objectiveKey: text("objective_key").notNull(),
	status: text().default('starting').notNull(),
	runId: text("run_id"),
	findings: jsonb(),
	failureCode: text("failure_code"),
	summary: text(),
	summaryFailure: text("summary_failure"),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	completedAt: timestamp("completed_at", { withTimezone: true, mode: 'string' }),
	acknowledgedAt: timestamp("acknowledged_at", { withTimezone: true, mode: 'string' }),
	seenAt: timestamp("seen_at", { withTimezone: true, mode: 'string' }),
	replyPending: boolean("reply_pending").default(true).notNull(),
	replyRunId: text("reply_run_id"),
	replyFailure: text("reply_failure"),
	retryOf: uuid("retry_of"),
	retryCount: integer("retry_count").default(0).notNull(),
}, (table) => [
	uniqueIndex("ai_research_objective_attempt").using("btree", table.conversationId.asc().nullsLast().op("int4_ops"), table.messageId.asc().nullsLast().op("text_ops"), table.objectiveKey.asc().nullsLast().op("int4_ops"), table.retryCount.asc().nullsLast().op("int4_ops")),
	foreignKey({
			columns: [table.conversationId, table.messageId],
			foreignColumns: [aiMessages.conversationId, aiMessages.id],
			name: "ai_research_jobs_conversation_id_message_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.retryOf],
			foreignColumns: [table.id],
			name: "ai_research_jobs_retry_of_fkey"
		}).onDelete("cascade"),
	unique("ai_research_jobs_run_id_key").on(table.runId),
	unique("ai_research_jobs_retry_of_key").on(table.retryOf),
	check("ai_research_jobs_status_check", sql`status = ANY (ARRAY['starting'::text, 'running'::text, 'completed'::text, 'failed'::text])`),
	check("ai_research_jobs_check", sql`(status = 'completed'::text) = (findings IS NOT NULL)`),
	check("ai_research_jobs_check1", sql`(status = ANY (ARRAY['completed'::text, 'failed'::text])) = (completed_at IS NOT NULL)`),
	check("ai_research_retry_limit", sql`((retry_of IS NULL) AND (retry_count = 0)) OR ((retry_of IS NOT NULL) AND ((retry_count >= 1) AND (retry_count <= 3)))`),
]);

export const providerInvitations = pgTable("provider_invitations", {
	email: text().primaryKey().notNull(),
	invitedBy: uuid("invited_by"),
	invitedAt: timestamp("invited_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	acceptedBy: uuid("accepted_by"),
	acceptedAt: timestamp("accepted_at", { withTimezone: true, mode: 'string' }),
	requestedAdmin: boolean("requested_admin").default(false).notNull(),
	createdByAdmin: boolean("created_by_admin").default(false).notNull(),
	requestId: uuid("request_id").defaultRandom().notNull(),
	grantConsumedAt: timestamp("grant_consumed_at", { withTimezone: true, mode: 'string' }),
}, (table) => [
	foreignKey({
			columns: [table.acceptedBy],
			foreignColumns: [providers.id],
			name: "provider_invitations_accepted_by_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.invitedBy],
			foreignColumns: [providers.id],
			name: "provider_invitations_invited_by_fkey"
		}).onDelete("set null"),
	unique("provider_invitations_accepted_by_key").on(table.acceptedBy),
	check("provider_invitations_check", sql`(accepted_by IS NULL) = (accepted_at IS NULL)`),
	check("provider_invitations_email_check", sql`email = lower(TRIM(BOTH FROM email))`),
]);

export const protectedAccounts = pgTable("protected_accounts", {
	providerId: uuid("provider_id").primaryKey().notNull(),
}, (table) => [
	foreignKey({
			columns: [table.providerId],
			foreignColumns: [providers.id],
			name: "protected_accounts_provider_id_fkey"
		}).onDelete("restrict"),
]);

export const aiMessages = pgTable("ai_messages", {
	conversationId: uuid("conversation_id").notNull(),
	id: uuid().defaultRandom().notNull(),
	sequence: integer().notNull(),
	role: text().notNull(),
	status: text().notNull(),
	parts: jsonb().default([]).notNull(),
	attemptId: uuid("attempt_id"),
	runId: text("run_id"),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	failureCode: text("failure_code"),
}, (table) => [
	uniqueIndex("ai_messages_one_generating_per_thread").using("btree", table.conversationId.asc().nullsLast().op("uuid_ops")).where(sql`(status = 'generating'::text)`),
	foreignKey({
			columns: [table.conversationId],
			foreignColumns: [aiConversations.id],
			name: "ai_messages_conversation_id_fkey"
		}).onDelete("cascade"),
	primaryKey({ columns: [table.id, table.conversationId], name: "ai_messages_pkey"}),
	unique("ai_messages_attempt_id_key").on(table.attemptId),
	unique("ai_messages_run_id_key").on(table.runId),
	unique("ai_messages_conversation_id_sequence_key").on(table.sequence, table.conversationId),
	check("ai_messages_sequence_check", sql`sequence > 0`),
	check("ai_messages_role_check", sql`role = ANY (ARRAY['user'::text, 'assistant'::text])`),
	check("ai_messages_status_check", sql`status = ANY (ARRAY['generating'::text, 'completed'::text, 'interrupted'::text])`),
	check("ai_messages_check", sql`((role = 'user'::text) AND (status = 'completed'::text) AND (attempt_id IS NULL) AND (run_id IS NULL)) OR ((role = 'assistant'::text) AND (attempt_id IS NOT NULL))`),
	check("ai_messages_failure_status", sql`(failure_code IS NULL) OR (status = 'interrupted'::text)`),
]);
