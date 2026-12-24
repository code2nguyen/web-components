export default function NotFound() {
  return (
    <main className="auth">
      <c2-status-panel status="info" heading="There is nothing here" description="It was removed, or you may not see it." heading-level={1}>
        <c2-link-button slot="actions" href="/orders">
          Go to the orders
        </c2-link-button>
      </c2-status-panel>
    </main>
  )
}
