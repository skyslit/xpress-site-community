import express from 'express'
import { authorizationServerMetadata } from '../../services/oauth'

/** RFC 8414 metadata, at the issuer's root so MCP clients find it from the issuer alone. */
const router = express.Router()

router.get('/.well-known/oauth-authorization-server', (_req, res) => {
  res.set('Cache-Control', 'public, max-age=300')
  res.json(authorizationServerMetadata())
})

export default router
