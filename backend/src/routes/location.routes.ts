import { Router } from 'express'
import { searchLocations } from '../controllers/location.controller.js'

export const locationRouter = Router()

// GET /api/v1/location/search?q=<query>
// LocationIQ real-time autocomplete proxy with Nominatim fallback (restricted to Pakistan)
locationRouter.get('/search', searchLocations)
