import { initTRPC } from '@trpc/server'
import { container } from 'tsyringe'
import { ReportService } from '../../services/ReportService'
import { FinanceService } from '../../services/FinanceService'
import { ExpenseBudgets, FinanceInput } from '../schemas/finance.schema'
import { YearReportInput } from '../schemas/report.schema'
import { adminOnly } from '../access'

const t = initTRPC.create()
// Revenue is company-internal: closed in staff access
const adminProcedure = t.procedure.use(t.middleware(adminOnly))
const service = container.resolve(ReportService)
const finance = container.resolve(FinanceService)

export const reportRouter = t.router({
  year: adminProcedure.input(YearReportInput).query(({ input }) => service.year(input.year)),
  ksk: adminProcedure.input(YearReportInput).query(({ input }) => service.ksk(input.year)),
  /** Income and expenses of a period, filtered */
  finance: adminProcedure.input(FinanceInput).query(({ input }) => finance.report(input)),
  budgets: adminProcedure.query(() => finance.budgets()),
  setBudgets: adminProcedure
    .input(ExpenseBudgets)
    .mutation(({ input }) => finance.setBudgets(input)),
  years: adminProcedure.query(() => service.years())
})
