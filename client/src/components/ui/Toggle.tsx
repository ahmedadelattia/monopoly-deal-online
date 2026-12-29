export function Toggle({ checked, onChange, disabled, label }: { checked: boolean; onChange: (next: boolean) => void; disabled?: boolean; label: string }) {
  return <button type="button" role="switch" className="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)} />;
}

/** A setting with its explanation and a switch. */
export function ToggleRow({ label, hint, ...rest }: { label: string; hint?: string; checked: boolean; onChange: (next: boolean) => void; disabled?: boolean }) {
  return (
    <div className="setting">
      <div>
        <strong>{label}</strong>
        {hint && <p>{hint}</p>}
      </div>
      <Toggle label={label} {...rest} />
    </div>
  );
}
