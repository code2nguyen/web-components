'use client'

import { SyncStatus, syncStatusTone, type SyncState } from '@c2n/core/sync-status.js'
import { DataSourceError, toFormErrors } from '@c2n/data/rest.js'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState } from 'react'
import { messageOf, sendJson } from '@/lib/api'
import { formatDay, formatMoney, STATUSES } from '@/lib/format'
import type { Order } from '@/lib/orders'
import { useCustomEvent } from './c2n/useCustomEvent'

const STATE_LABELS: Record<SyncState, string> = { saved: 'Saved', pending: 'Not saved', saving: 'Saving…', offline: 'Offline', error: 'Not saved' }
const FIELD_LABELS = { customer: 'Customer', email: 'Email', city: 'City', status: 'Status', amount: 'Amount', placedOn: 'Placed on', note: 'Note' } as const
const PROGRESS = ['Created', 'Paid', 'Shipped']
const PROGRESS_AT: Record<Order['status'], number> = { draft: 0, paid: 1, shipped: 2, cancelled: -1 }
type Values = Record<string, unknown>

export function OrderForm({ order: initial }: Readonly<{ order: Order }>) {
  const form = useRef<HTMLElementTagNameMap['c2-form']>(null)
  const [order, setOrder] = useState(initial)
  const [conflict, setConflict] = useState<{ theirs: Order; mine: Values }>()
  const [problem, setProblem] = useState<string>()
  // The version the next save starts from. "Save mine" moves it to theirs, also when the server then refuses a field.
  const base = useRef(initial.version)
  const router = useRouter()
  // A save is never sent later by itself: someone may have changed the order in between.
  const sync = useMemo(() => new SyncStatus({ retryWhenOnline: false }), [])
  const [state, setState] = useState<SyncState>('saved')

  useEffect(() => {
    const show = () => setState(sync.state)
    sync.addEventListener('change', show)
    sync.connect()
    return () => {
      sync.removeEventListener('change', show)
      sync.disconnect()
    }
  }, [sync])

  const save = async (values: Values) => {
    setProblem(undefined)
    if (!sync.online) {
      setProblem('You are offline. Save again when the connection is back.')
      throw {}
    }
    // What is typed while the save is under way would be lost: a saved order is a new form. Set here and not by a render,
    // which would come too late for the form to focus a field the server refused.
    const fields = form.current
    if (fields) fields.inert = true
    try {
      const saved = await sync.save(() => sendJson<Order>(`/api/orders/${order.id}`, 'PATCH', { ...values, version: base.current }))
      // The errors of a refused "Save mine" stay on the form until they are taken off.
      form.current?.setErrors({})
      if (saved) {
        base.current = saved.version
        setOrder(saved)
        // The pages kept for the Back button hold the old values.
        router.refresh()
      }
      setConflict(undefined)
    } catch (error) {
      const theirs = error instanceof DataSourceError && error.status === 409 ? (error.body as { current?: Order }).current : undefined
      if (theirs) setConflict({ theirs, mine: values })
      else {
        // Someone's change was the news; now it is these errors.
        setConflict(undefined)
        const errors = toFormErrors(error)
        if (errors) throw errors
        setProblem(messageOf(error))
      }
      // A rejection keeps the form unsaved.
      throw {}
    } finally {
      if (fields) fields.inert = false
    }
  }

  useCustomEvent(form, 'valid-submit', ({ detail }) => {
    detail.waitUntil(save(Object.fromEntries(detail.formData)))
  })
  useCustomEvent(form, 'dirty-change', ({ detail }) => {
    if (detail.dirty) sync.change()
    else if (sync.state === 'pending') sync.markSaved()
  })

  // The form stays open to changes under the question: it is about what the form holds now.
  const inConflict = Boolean(conflict)
  useEffect(() => {
    const element = form.current
    if (!inConflict || !element) return
    const update = () => setConflict((asked) => asked && { ...asked, mine: element.values })
    const types = ['input', 'change'] as const
    for (const type of types) element.addEventListener(type, update)
    return () => {
      for (const type of types) element.removeEventListener(type, update)
    }
  }, [inConflict])

  const keepMine = () => {
    if (!conflict) return
    base.current = conflict.theirs.version
    save(form.current?.values ?? conflict.mine).then(
      () => form.current?.markPristine(),
      (errors: Record<string, string>) => form.current?.setErrors(errors),
    )
  }
  const takeTheirs = () => {
    if (!conflict) return
    base.current = conflict.theirs.version
    form.current?.setErrors({})
    setProblem(undefined)
    setOrder(conflict.theirs)
    // Without a connection a refresh would leave the page.
    if (sync.online) router.refresh()
    setConflict(undefined)
    sync.markSaved()
  }
  const changed =
    conflict &&
    (Object.keys(FIELD_LABELS) as (keyof typeof FIELD_LABELS)[]).filter((name) => String(conflict.theirs[name] ?? '') !== String(conflict.mine[name] ?? ''))

  const { label, tone } = STATUSES[order.status]
  return (
    <div className="page page--medium">
      <c2-page-header parent-href="/orders" parent-label="Orders">
        <c2-breadcrumb slot="breadcrumb">
          <c2-link-button href="/orders">Orders</c2-link-button>
          <c2-link-button>{order.number}</c2-link-button>
        </c2-breadcrumb>
        <h1>{order.number}</h1>
        <c2-badge slot="title-suffix" tone={tone}>
          {label}
        </c2-badge>
        <span slot="description">Placed on {formatDay(order.placedOn)}</span>
        <c2-status-light slot="actions" className="save-state" tone={syncStatusTone(state)} pulse={state === 'saving' || undefined} role="status">
          {STATE_LABELS[state]}
        </c2-status-light>
        <c2-button slot="actions" running={state === 'saving' || undefined} onClick={() => void form.current?.submit()}>
          Save
        </c2-button>
      </c2-page-header>
      {problem && <c2-banner variant="error" message={problem} callout role="alert"></c2-banner>}
      {conflict && (
        <c2-card className="conflict" role="alert">
          <h2 slot="header">Someone else changed this order</h2>
          <p>Nothing of yours was saved. These fields differ from what you typed:</p>
          <ul>
            {changed?.map((name) => (
              <li key={name}>
                {FIELD_LABELS[name]}: theirs is “{String(conflict.theirs[name] ?? '')}”, yours is “{String(conflict.mine[name] ?? '')}”
              </li>
            ))}
          </ul>
          <c2-button slot="footer" className="button-outline" disabled={state === 'saving' || undefined} onClick={takeTheirs}>
            Use theirs
          </c2-button>
          <c2-button slot="footer" running={state === 'saving' || undefined} onClick={keepMine}>
            Save mine
          </c2-button>
        </c2-card>
      )}
      <div className="record">
        {/* A new version is a new form: its fields start from what was saved. */}
        <c2-form ref={form} warn-unsaved>
          <form className="stack" noValidate key={order.version}>
            <c2-card>
              <h2 slot="header">Customer</h2>
              <div className="fields">
                <c2-form-field label="Customer">
                  <c2-text-field name="customer" value={order.customer} required></c2-text-field>
                </c2-form-field>
                <c2-form-field label="Email">
                  <c2-text-field name="email" type="email" value={order.email} required></c2-text-field>
                </c2-form-field>
                <c2-form-field className="wide" label="City">
                  <c2-text-field name="city" value={order.city ?? ''}></c2-text-field>
                </c2-form-field>
              </div>
            </c2-card>
            <c2-card>
              <h2 slot="header">Order</h2>
              <div className="fields fields--three">
                <c2-form-field label="Status">
                  <c2-select name="status" value={order.status} required>
                    {(Object.keys(STATUSES) as Order['status'][]).map((value) => (
                      <c2-list-item key={value} value={value}>
                        {STATUSES[value].label}
                      </c2-list-item>
                    ))}
                  </c2-select>
                </c2-form-field>
                <c2-form-field label="Amount">
                  <c2-number-input name="amount" min={0} step="0.01" value={String(order.amount)} hide-steppers required>
                    <span slot="prefix">€</span>
                  </c2-number-input>
                </c2-form-field>
                <c2-form-field label="Placed on">
                  <c2-date-input name="placedOn" value={order.placedOn} required></c2-date-input>
                </c2-form-field>
              </div>
            </c2-card>
            <c2-card>
              <h2 slot="header">Note</h2>
              <c2-textarea name="note" rows={4} maxlength={2000} value={order.note ?? ''} aria-label="Note" placeholder="Only your team sees it"></c2-textarea>
            </c2-card>
          </form>
        </c2-form>
        <aside className="stack" aria-label="Summary">
          <c2-card>
            <div className="total">
              <span className="muted">Total</span>
              <strong>{formatMoney(order.amount)}</strong>
            </div>
            <c2-steps className="progress" aria-label="Progress">
              {order.status === 'cancelled' ? (
                <c2-step status="error" label="Cancelled"></c2-step>
              ) : (
                PROGRESS.map((step, i) => <c2-step key={step} status={i <= PROGRESS_AT[order.status] ? 'success' : 'pending'} label={step}></c2-step>)
              )}
            </c2-steps>
          </c2-card>
          <c2-card>
            <div className="person">
              <c2-avatar name={order.customer} initial-count={2} auto-color aria-hidden="true"></c2-avatar>
              <div className="entry__text">
                <strong>{order.customer}</strong>
                <a className="ellipsis" title={order.email} href={`mailto:${order.email}`}>
                  {order.email}
                </a>
              </div>
            </div>
          </c2-card>
          <p className="muted small">
            Last changed <c2-relative-time date={String(order.updatedAt)}></c2-relative-time>
          </p>
        </aside>
      </div>
    </div>
  )
}
