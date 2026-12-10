// Password box with an eye button: a masked box hides typos, so the eye lets the user check what they typed.
// The eye is type="button" — inside a form a plain button would submit the form.
import { useState, type ChangeEvent } from "react";
import { Eye, EyeOff } from "lucide-react";

export function PasswordInput({ id, value, onChange, placeholder, autoComplete }: {
  id: string;
  value: string;
  onChange: (e: ChangeEvent<HTMLInputElement>) => void;
  placeholder: string;
  autoComplete: "current-password" | "new-password";
}) {
  const [shown, setShown] = useState(false);
  return (
    <div className="lg-password">
      <input
        id={id}
        className="lg-input lg-input-password"
        type={shown ? "text" : "password"}
        autoComplete={autoComplete}
        placeholder={placeholder}
        value={value}
        onChange={onChange}
      />
      <button
        type="button"
        className="lg-eye"
        aria-label={shown ? "비밀번호 숨기기" : "비밀번호 보기"}
        aria-pressed={shown}
        onClick={() => setShown((v) => !v)}
      >
        {shown ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
      </button>
    </div>
  );
}
