import { initTRPC } from '@trpc/server'
import { container } from 'tsyringe'
import { ReportService } from '../../services/ReportService'
import { YearReportInput } from '../schemas/report.schema'
import { adminOnly } from '../access'

const t = initTRPC.create()
// Revenue is company-internal: closed in staff access
const adminProcedure = t.procedure.use(t.middleware(adminOnly))
const service = container.resolve(ReportService)

export const reportRouter = t.router({
  year: adminProcedure.input(YearReportInput).query(({ input }) => service.year(input.year)),
  ksk: adminProcedure.input(YearReportInput).query(({ input }) => service.ksk(input.year)),
  years: adminProcedure.query(() => service.years())
})
