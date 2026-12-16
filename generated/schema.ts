import { pgTable, pgSchema, uuid, text, boolean, timestamp, foreignKey, unique, check, index, jsonb } from "drizzle-orm/pg-core"
import { sql } from "drizzle-orm"

export const neonAuth = pgSchema("neon_auth");


export const userInNeonAuth = neonAuth.table("user", {
	id: uuid().defaultRandom().notNull(),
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
});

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
			foreignColumns: [userInNeonAuth.id],
			name: "administrators_id_fkey"
		}).onDelete("cascade"),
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

export const providerInvitations = pgTable("provider_invitations", {
	email: text().primaryKey().notNull(),
	invitedBy: uuid("invited_by"),
	invitedAt: timestamp("invited_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	acceptedBy: uuid("accepted_by"),
	acceptedAt: timestamp("accepted_at", { withTimezone: true, mode: 'string' }),
}, (table) => [
	foreignKey({
			columns: [table.invitedBy],
			foreignColumns: [administrators.id],
			name: "provider_invitations_invited_by_fkey"
		}).onDelete("set null"),
	foreignKey({
			columns: [table.acceptedBy],
			foreignColumns: [providers.id],
			name: "provider_invitations_accepted_by_fkey"
		}).onDelete("cascade"),
	unique("provider_invitations_accepted_by_key").on(table.acceptedBy),
	check("provider_invitations_email_check", sql`email = lower(TRIM(BOTH FROM email))`),
	check("provider_invitations_check", sql`(accepted_by IS NULL) = (accepted_at IS NULL)`),
]);

export const clients = pgTable("clients", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	providerId: uuid("provider_id").notNull(),
	displayName: text("display_name"),
}, (table) => [
	index("clients_by_provider").using("btree", table.providerId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.providerId],
			foreignColumns: [providers.id],
			name: "clients_provider_id_fkey"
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
