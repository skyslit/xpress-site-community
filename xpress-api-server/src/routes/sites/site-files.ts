import express from 'express'
import multer from 'multer'
import { xpressSecurity } from '@skyslit/xpress-defense'
import {
  deleteSiteFiles,
  getSiteFileBytes,
  listSiteFileCrops,
  listSiteFiles,
  searchStockPhotos,
  uploadSiteFile,
} from '../../services/site-files'
import {
  siteFilesDeleteBodySchema,
  siteFilesFileIdQuerySchema,
  siteFilesListQuerySchema,
  siteFilesObjectIdQuerySchema,
  siteIdQuerySchema,
} from '../../services/site-files/schemas'
import { getSiteMediaUsage } from '../../services/site-media-quota'

const router = express.Router()

const requireSiteAccess = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authorized', requiredRoles: [] },
])

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true)
      return
    }
    cb(new Error('Only image uploads are allowed'))
  },
})

function parseSiteIdQuery(req: express.Request): string | null {
  const parsed = siteIdQuerySchema.safeParse({
    siteId: typeof req.query.siteId === 'string' ? req.query.siteId : '',
  })
  return parsed.success ? parsed.data.siteId : null
}

function serviceErrorStatus(error: unknown): number {
  if (error && typeof error === 'object' && 'status' in error) {
    const status = (error as { status?: unknown }).status
    if (typeof status === 'number') return status
  }
  return 500
}

router.post(
  '/files',
  requireSiteAccess,
  (req, res, next) => {
    upload.single('file')(req, res, (err) => {
      if (!err) {
        next()
        return
      }
      if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
        res.status(400).json({ error: 'File too large (max 15MB)' })
        return
      }
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Invalid file upload',
      })
    })
  },
  async (req, res) => {
    try {
      const siteId = parseSiteIdQuery(req)
      if (!siteId) {
        return res
          .status(400)
          .json({ error: 'A valid siteId query parameter is required' })
      }

      const file = req.file
      if (!file) {
        return res.status(400).json({ error: 'No file provided' })
      }

      const ghostImage = req.body?.ghostImage === 'true'
      const originalImageId =
        typeof req.body?.originalImageId === 'string' &&
        req.body.originalImageId.trim()
          ? req.body.originalImageId.trim()
          : null

      const result = await uploadSiteFile({
        siteId,
        fileName: file.originalname || 'upload.webp',
        fileBuffer: file.buffer,
        ghostImage,
        originalImageId,
      })

      return res.status(200).json({
        success: true,
        fileId: result.fileId,
        fileName: result.fileName,
      })
    } catch (error) {
      console.error('Error uploading site file:', error)
      return res.status(serviceErrorStatus(error)).json({
        error: error instanceof Error ? error.message : 'Failed to upload file',
      })
    }
  },
)

router.get('/media-usage', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res
        .status(400)
        .json({ error: 'A valid siteId query parameter is required' })
    }

    const usage = await getSiteMediaUsage(siteId)
    return res.status(200).json({ success: true, ...usage })
  } catch (error) {
    console.error('Error loading media usage:', error)
    return res.status(serviceErrorStatus(error)).json({
      error:
        error instanceof Error ? error.message : 'Failed to load media usage',
    })
  }
})

router.get('/files', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res
        .status(400)
        .json({ error: 'A valid siteId query parameter is required' })
    }

    const parsed = siteFilesListQuerySchema.safeParse({
      page: req.query.page,
      limit: req.query.limit,
    })
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid pagination query' })
    }

    const result = await listSiteFiles({
      siteId,
      page: parsed.data.page,
      limit: parsed.data.limit,
    })

    return res.status(200).json({
      success: true,
      files: result.files,
      count: result.count,
      pagination: result.pagination,
    })
  } catch (error) {
    console.error('Error listing site files:', error)
    return res.status(serviceErrorStatus(error)).json({
      error: error instanceof Error ? error.message : 'Failed to fetch files',
    })
  }
})

router.get('/files/:fileId/crops', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res
        .status(400)
        .json({ error: 'A valid siteId query parameter is required' })
    }

    const parsedFileId = siteFilesObjectIdQuerySchema.safeParse({
      fileId: req.params.fileId,
    })
    if (!parsedFileId.success) {
      return res.status(400).json({ error: 'Invalid file id' })
    }

    const result = await listSiteFileCrops({
      siteId,
      fileId: parsedFileId.data.fileId,
    })

    return res.status(200).json({
      success: true,
      files: result.files,
    })
  } catch (error) {
    console.error('Error listing site file crops:', error)
    return res.status(serviceErrorStatus(error)).json({
      error:
        error instanceof Error ? error.message : 'Failed to fetch file crops',
    })
  }
})

router.get('/files/:fileId', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res
        .status(400)
        .json({ error: 'A valid siteId query parameter is required' })
    }

    const parsedFileId = siteFilesFileIdQuerySchema.safeParse({
      fileId: req.params.fileId,
    })
    if (!parsedFileId.success) {
      return res.status(400).json({ error: 'Invalid file id' })
    }

    const forCrop = req.query.forCrop === '1'
    const { bytes, contentType, sourceFileId } = await getSiteFileBytes({
      siteId,
      fileId: parsedFileId.data.fileId,
      forCrop,
    })

    res.setHeader('Content-Type', contentType)
    res.setHeader('Cache-Control', 'private, max-age=3600')
    if (forCrop) {
      res.setHeader('X-Source-File-Id', sourceFileId)
    }
    return res.status(200).send(bytes)
  } catch (error) {
    console.error('Error reading site file:', error)
    return res.status(serviceErrorStatus(error)).json({
      error: error instanceof Error ? error.message : 'Failed to read file',
    })
  }
})

router.post('/files/delete', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res
        .status(400)
        .json({ error: 'A valid siteId query parameter is required' })
    }

    const parsed = siteFilesDeleteBodySchema.safeParse(req.body)
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid delete payload' })
    }

    const result = await deleteSiteFiles({
      siteId,
      fileIds: parsed.data.fileIds,
      includeCrops: parsed.data.includeCrops,
    })

    return res.status(200).json({
      success: true,
      deletedCount: result.deletedCount,
    })
  } catch (error) {
    console.error('Error deleting site files:', error)
    return res.status(serviceErrorStatus(error)).json({
      error: error instanceof Error ? error.message : 'Failed to delete files',
    })
  }
})

router.delete('/files', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res
        .status(400)
        .json({ error: 'A valid siteId query parameter is required' })
    }

    const parsedFileId = siteFilesObjectIdQuerySchema.safeParse({
      fileId: typeof req.query.fileId === 'string' ? req.query.fileId : '',
    })
    if (!parsedFileId.success) {
      return res.status(400).json({ error: 'siteId and fileId are required' })
    }

    await deleteSiteFiles({
      siteId,
      fileIds: [parsedFileId.data.fileId],
      includeCrops: false,
    })

    return res.status(200).json({ success: true })
  } catch (error) {
    console.error('Error deleting site file:', error)
    return res.status(serviceErrorStatus(error)).json({
      error: error instanceof Error ? error.message : 'Failed to delete file',
    })
  }
})

router.get('/stock-photos', requireSiteAccess, async (req, res) => {
  try {
    const query = typeof req.query.query === 'string' ? req.query.query : ''
    const data = await searchStockPhotos(query)
    return res.status(200).json(data)
  } catch (error) {
    console.error('Error searching stock photos:', error)
    return res.status(serviceErrorStatus(error)).json({
      error:
        error instanceof Error ? error.message : 'Failed to fetch images from Pexels',
    })
  }
})

export default router
