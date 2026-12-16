import { relations } from "drizzle-orm/relations";
import { providers, administrators, clients, resultCorrections, labExtractions, labDocuments, userInNeonAuth, developmentIdentities, accessAudit, labAudit, providerInvitations } from "./schema";

export const administratorsRelations = relations(administrators, ({one, many}) => ({
	provider: one(providers, {
		fields: [administrators.id],
		references: [providers.id]
	}),
	providerInvitations: many(providerInvitations),
}));

export const providersRelations = relations(providers, ({one, many}) => ({
	administrators: many(administrators),
	clients: many(clients),
	resultCorrections: many(resultCorrections),
	userInNeonAuth: one(userInNeonAuth, {
		fields: [providers.id],
		references: [userInNeonAuth.id]
	}),
	providerInvitations: many(providerInvitations),
}));

export const clientsRelations = relations(clients, ({one, many}) => ({
	provider: one(providers, {
		fields: [clients.providerId],
		references: [providers.id]
	}),
	labDocuments: many(labDocuments),
	labAudits: many(labAudit),
}));

export const resultCorrectionsRelations = relations(resultCorrections, ({one}) => ({
	provider: one(providers, {
		fields: [resultCorrections.correctedBy],
		references: [providers.id]
	}),
	labExtraction: one(labExtractions, {
		fields: [resultCorrections.extractionId],
		references: [labExtractions.id]
	}),
}));

export const labExtractionsRelations = relations(labExtractions, ({one, many}) => ({
	resultCorrections: many(resultCorrections),
	labDocument: one(labDocuments, {
		fields: [labExtractions.documentId],
		references: [labDocuments.id]
	}),
}));

export const labDocumentsRelations = relations(labDocuments, ({one, many}) => ({
	client: one(clients, {
		fields: [labDocuments.clientId],
		references: [clients.id]
	}),
	labExtractions: many(labExtractions),
	labAudits: many(labAudit),
}));

export const userInNeonAuthRelations = relations(userInNeonAuth, ({many}) => ({
	providers: many(providers),
	developmentIdentities: many(developmentIdentities),
	accessAudits: many(accessAudit),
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

export const providerInvitationsRelations = relations(providerInvitations, ({one}) => ({
	provider: one(providers, {
		fields: [providerInvitations.acceptedBy],
		references: [providers.id]
	}),
	administrator: one(administrators, {
		fields: [providerInvitations.invitedBy],
		references: [administrators.id]
	}),
}));