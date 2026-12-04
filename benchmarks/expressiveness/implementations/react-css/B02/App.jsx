import { createRoot } from 'react-dom/client';
import './styles.css';
const Icon = ({ n }) => <svg><use href={`icons.svg#${n}`} /></svg>;
const Field = ({ id, label, error, ...props }) => (
  <div className="field">
    <label className="f" htmlFor={id}>{label}</label>
    <input id={id} className={error ? 'invalid' : ''} aria-invalid={!!error} aria-describedby={error ? id + '-e' : undefined} {...props} />
    {error && <div className="err" id={id + '-e'} role="alert">{error}</div>}
  </div>
);
const Login = () => (
  <main className="card">
    <div className="brand"><span className="logo"><Icon n="bolt" /></span>Nimbus</div>
    <h1>Welcome back</h1><p className="sub">Sign in to your account to continue</p>
    <form onSubmit={(e) => e.preventDefault()}>
      <Field id="e" label="Email" type="email" defaultValue="ana@nimbus.dev" />
      <Field id="p" label="Password" type="password" defaultValue="secret" error="Incorrect email or password" />
      <div className="row"><label><input type="checkbox" defaultChecked /> Remember me</label><a href="#">Forgot password?</a></div>
      <button className="btn primary">Sign in</button>
      <button className="btn secondary" disabled type="button">Continue with SSO</button>
    </form>
    <p className="foot">Don't have an account? <a href="#">Create one</a></p>
  </main>
);
createRoot(document.getElementById('root')).render(<Login />);
