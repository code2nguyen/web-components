/** The mark of an organization: its initial on the brand colour. */
export function Brand({ name, detail }: Readonly<{ name: string; detail?: string }>) {
  return (
    <span className="brand">
      <span className="brand__mark" aria-hidden="true">
        {name.slice(0, 1)}
      </span>
      <span className="brand__text">
        <strong>{name}</strong>
        {detail && <small>{detail}</small>}
      </span>
    </span>
  )
}
