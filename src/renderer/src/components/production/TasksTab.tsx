import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { Timeline } from '@/components/timeline/Timeline'
import { trpcReact } from '@/lib/trpc'
import { toast } from '@/lib/toast'
import { cn, formatShortDate } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import {
  RIGHTS_SOCIETY_LABELS,
  TASK_CATEGORY_LABELS,
  TaskCategory,
  type ProductionDto
} from '../../../../main/api/schemas/production.schema'
import { t } from '../../../../main/i18n/translate'

/**
 * The promoter's duties by kind: permits, safety, music rights (GEMA/AKM), taxes (KSK,
 * withholding tax), insurance. Started from the promoter country's list; ticked, added, deleted
 * here. Dates fixed by law come with the list, the others are suggestions.
 */
export function TasksTab({ production }: { production: ProductionDto }) {
  const utils = trpcReact.useUtils()
  const refresh = () => void utils.production.invalidate()
  const onError = (error: { message: string }) =>
    toast.error(t('Aufgabe nicht gespeichert'), { description: error.message })
  const setDone = trpcReact.production.setTaskDone.useMutation({ onSettled: refresh, onError })
  const remove = trpcReact.production.deleteTask.useMutation({ onSettled: refresh, onError })
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState<TaskCategory>('other')
  const [dueDate, setDueDate] = useState('')
  const save = trpcReact.production.saveTask.useMutation({
    onSuccess: () => {
      setTitle('')
      setDueDate('')
      refresh()
    },
    onError
  })

  return (
    <div className="space-y-6">
      <p className="text-sm text-muted-foreground">
        {t(
          'Vorschläge für {{country}}, Musikrechte über {{society}}. Fristen ohne gesetzliches Datum sind Vorschläge – bitte mit Behörde und Steuerbüro abstimmen.',
          {
            country: production.country === 'AT' ? t('Österreich') : production.country || 'DE',
            society: RIGHTS_SOCIETY_LABELS[production.rightsSociety]
          }
        )}
      </p>

      <Timeline
        min={2}
        items={production.tasks.flatMap((task) =>
          task.dueDate
            ? [
                {
                  key: `task:${task.id}`,
                  label: task.title,
                  date: task.dueDate,
                  state: task.doneAt ? 'done' : 'open'
                }
              ]
            : []
        )}
      />

      {TaskCategory.options.map((group) => {
        const tasks = production.tasks.filter((task) => task.category === group)
        if (tasks.length === 0) return null
        return (
          <section key={group}>
            <h3 className="mb-2 text-sm font-semibold">{TASK_CATEGORY_LABELS[group]}</h3>
            <ul className="divide-y rounded-md border">
              {tasks.map((task) => (
                <li key={task.id} className="group flex items-center gap-3 px-3 py-2 text-sm">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-primary"
                    checked={task.doneAt !== null}
                    aria-label={task.title}
                    onChange={(event) =>
                      setDone.mutate({ id: task.id, done: event.target.checked })
                    }
                  />
                  <span
                    className={cn('flex-1', task.doneAt && 'text-muted-foreground line-through')}
                  >
                    {task.title}
                  </span>
                  {task.dueDate && (
                    <span
                      className={cn(
                        'tabular-nums text-muted-foreground',
                        task.overdue && 'font-medium text-destructive'
                      )}
                    >
                      {task.overdue ? t('überfällig seit') : t('bis')}{' '}
                      {formatShortDate(task.dueDate)}
                    </span>
                  )}
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                    aria-label={t('Aufgabe löschen')}
                    onClick={() => remove.mutate({ id: task.id })}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        )
      })}

      <form
        className="flex flex-wrap items-end gap-2 rounded-md border border-dashed p-3"
        onSubmit={(event) => {
          event.preventDefault()
          if (title.trim())
            save.mutate({
              productionId: production.id,
              title,
              category,
              dueDate: dueDate || null,
              notes: ''
            })
        }}
      >
        <Input
          className="min-w-64 flex-1"
          placeholder={t('Neue Aufgabe, z. B. Bauzaun bestellen')}
          aria-label={t('Neue Aufgabe')}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />
        <Select value={category} onValueChange={(value) => setCategory(value as TaskCategory)}>
          <SelectTrigger className="w-44" aria-label={t('Bereich')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {TaskCategory.options.map((option) => (
              <SelectItem key={option} value={option}>
                {TASK_CATEGORY_LABELS[option]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          type="date"
          className="w-40"
          aria-label={t('Frist')}
          value={dueDate}
          onChange={(event) => setDueDate(event.target.value)}
        />
        <Button type="submit" disabled={!title.trim() || save.isPending}>
          {t('Hinzufügen')}
        </Button>
      </form>
    </div>
  )
}
