import { createRoot } from 'react-dom/client';
const Icon = ({ n, className }) => <svg className={className}><use href={`icons.svg#${n}`} /></svg>;
const ring = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4f46e5]';
const Field = ({ id, label, error, ...props }) => (
  <div className="mb-4">
    <label className="mb-1.5 block text-sm font-medium" htmlFor={id}>{label}</label>
    <input id={id} aria-invalid={!!error} aria-describedby={error ? id + '-e' : undefined} className={`h-10 w-full rounded-lg border px-3 text-sm ${error ? 'border-[#dc2626]' : 'border-[#d1d5db]'} ${ring}`} {...props} />
    {error && <div className="mt-1.5 text-[13px] text-[#dc2626]" id={id + '-e'} role="alert">{error}</div>}
  </div>
);
const Login = () => (
  <main className="w-full max-w-[400px] rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-sm sm:p-8">
    <div className="mb-6 flex items-center gap-2.5 text-lg font-bold"><span className="grid size-9 place-items-center rounded-[10px] bg-[#4f46e5] text-white"><Icon n="bolt" className="size-5" /></span>Nimbus</div>
    <h1 className="mb-1 text-2xl font-bold">Welcome back</h1><p className="mb-6 text-sm text-[#6b7280]">Sign in to your account to continue</p>
    <form onSubmit={(e) => e.preventDefault()}>
      <Field id="e" label="Email" type="email" defaultValue="ana@nimbus.dev" />
      <Field id="p" label="Password" type="password" defaultValue="secret" error="Incorrect email or password" />
      <div className="mb-5 mt-1 flex items-center justify-between text-sm"><label className="flex items-center gap-2"><input type="checkbox" defaultChecked /> Remember me</label><a href="#" className="text-[#4f46e5]">Forgot password?</a></div>
      <button className={`h-10 w-full cursor-pointer rounded-lg bg-[#4f46e5] text-sm font-semibold text-white ${ring}`}>Sign in</button>
      <button disabled type="button" className="mt-3 h-10 w-full cursor-not-allowed rounded-lg border border-[#d1d5db] bg-white text-sm font-semibold opacity-50">Continue with SSO</button>
    </form>
    <p className="mt-5 text-center text-sm text-[#6b7280]">Don't have an account? <a href="#" className="text-[#4f46e5]">Create one</a></p>
  </main>
);
createRoot(document.getElementById('root')).render(<div className="grid min-h-screen place-items-center bg-[#f9fafb] p-4 font-sans text-[#111827] sm:p-6"><Login /></div>);
