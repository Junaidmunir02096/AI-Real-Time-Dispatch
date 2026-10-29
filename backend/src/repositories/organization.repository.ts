import { prisma } from '../database/prisma.js'

export function findOrganizationSummaryBySlug(slug: string) {
  return prisma.organization.findUnique({
    where: { slug },
    include: {
      _count: {
        select: {
          users: true,
          drivers: true,
          orders: true,
          assignments: true,
        },
      },
    },
  })
}
