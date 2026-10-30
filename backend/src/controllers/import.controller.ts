import type { RequestHandler } from 'express'
import { confirmImport, getImportHistory, getTemplate, previewImport } from '../services/import.service.js'
import { getAuthenticationContext } from '../utils/authentication-context.js'
import { importConfirmPayloadSchema, importHistoryQuerySchema, importJobParamsSchema, importPreviewBodySchema } from '../validators/import.validators.js'
import { sendSuccess } from '../utils/api-response.js'

export const previewOrderImport: RequestHandler = async (request, response) => { const body = importPreviewBodySchema.parse(request.body); sendSuccess(request, response, await previewImport(getAuthenticationContext(request), body.fileName, body.csv)) }
export const confirmOrderImport: RequestHandler = async (request, response) => {
  const context = getAuthenticationContext(request)
  const params = importJobParamsSchema.parse(request.params)
  const body = importConfirmPayloadSchema.parse(request.body)
  sendSuccess(request, response, await confirmImport(context, params.jobId, body.csv, body.csvSha256, body.duplicatePolicy, request.requestId))
}
export const listOrderImports: RequestHandler = async (request, response) => {
  const query = importHistoryQuerySchema.parse(request.query)
  sendSuccess(request, response, await getImportHistory(getAuthenticationContext(request), query.page, query.pageSize))
}
export const downloadOrderTemplate: RequestHandler = async (request, response) => sendSuccess(request, response, getTemplate())
