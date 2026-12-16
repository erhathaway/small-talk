import { relations } from "drizzle-orm/relations";
import { userInNeonAuth, administrators, providers, providerInvitations, clients, developmentIdentities, accessAudit } from "./schema";

export const administratorsRelations = relations(administrators, ({one, many}) => ({
	userInNeonAuth: one(userInNeonAuth, {
		fields: [administrators.id],
		references: [userInNeonAuth.id]
	}),
	providerInvitations: many(providerInvitations),
}));

export const userInNeonAuthRelations = relations(userInNeonAuth, ({many}) => ({
	administrators: many(administrators),
	providers: many(providers),
	developmentIdentities: many(developmentIdentities),
	accessAudits: many(accessAudit),
}));

export const providersRelations = relations(providers, ({one, many}) => ({
	userInNeonAuth: one(userInNeonAuth, {
		fields: [providers.id],
		references: [userInNeonAuth.id]
	}),
	providerInvitations: many(providerInvitations),
	clients: many(clients),
}));

export const providerInvitationsRelations = relations(providerInvitations, ({one}) => ({
	administrator: one(administrators, {
		fields: [providerInvitations.invitedBy],
		references: [administrators.id]
	}),
	provider: one(providers, {
		fields: [providerInvitations.acceptedBy],
		references: [providers.id]
	}),
}));

export const clientsRelations = relations(clients, ({one}) => ({
	provider: one(providers, {
		fields: [clients.providerId],
		references: [providers.id]
	}),
}));

export const developmentIdentitiesRelations = relations(developmentIdentities, ({one}) => ({
	userInNeonAuth: one(userInNeonAuth, {
		fields: [developmentIdentities.userId],
		references: [userInNeonAuth.id]
	}),
}));

export const accessAuditRelations = relations(accessAudit, ({one}) => ({
	userInNeonAuth: one(userInNeonAuth, {
		fields: [accessAudit.ownerId],
		references: [userInNeonAuth.id]
	}),
}));