import { relations } from "drizzle-orm/relations";
import { providers, administrators, userInNeonAuth, providerInvitations, clients, developmentIdentities, accessAudit, labDocuments, labExtractions, resultCorrections, labAudit } from "./schema";

export const administratorsRelations = relations(administrators, ({one, many}) => ({
	provider: one(providers, {
		fields: [administrators.id],
		references: [providers.id]
	}),
	providerInvitations: many(providerInvitations),
}));

export const providersRelations = relations(providers, ({one, many}) => ({
	administrators: many(administrators),
	userInNeonAuth: one(userInNeonAuth, {
		fields: [providers.id],
		references: [userInNeonAuth.id]
	}),
	providerInvitations: many(providerInvitations),
	clients: many(clients),
	resultCorrections: many(resultCorrections),
}));

export const userInNeonAuthRelations = relations(userInNeonAuth, ({many}) => ({
	providers: many(providers),
	developmentIdentities: many(developmentIdentities),
	accessAudits: many(accessAudit),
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

export const clientsRelations = relations(clients, ({one, many}) => ({
	provider: one(providers, {
		fields: [clients.providerId],
		references: [providers.id]
	}),
	labAudits: many(labAudit),
	labDocuments: many(labDocuments),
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

export const labExtractionsRelations = relations(labExtractions, ({one, many}) => ({
	labDocument: one(labDocuments, {
		fields: [labExtractions.documentId],
		references: [labDocuments.id]
	}),
	resultCorrections: many(resultCorrections),
}));

export const labDocumentsRelations = relations(labDocuments, ({one, many}) => ({
	labExtractions: many(labExtractions),
	labAudits: many(labAudit),
	client: one(clients, {
		fields: [labDocuments.clientId],
		references: [clients.id]
	}),
}));

export const resultCorrectionsRelations = relations(resultCorrections, ({one}) => ({
	labExtraction: one(labExtractions, {
		fields: [resultCorrections.extractionId],
		references: [labExtractions.id]
	}),
	provider: one(providers, {
		fields: [resultCorrections.correctedBy],
		references: [providers.id]
	}),
}));

export const labAuditRelations = relations(labAudit, ({one}) => ({
	client: one(clients, {
		fields: [labAudit.clientId],
		references: [clients.id]
	}),
	labDocument: one(labDocuments, {
		fields: [labAudit.documentId],
		references: [labDocuments.id]
	}),
}));