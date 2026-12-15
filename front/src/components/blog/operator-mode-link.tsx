// [운영자 모드] at the top of the blog (docs/operator-design.md 2장): only for admin accounts (utils/operator.ts).
// It opens the operator console at /moderator.
import { Link } from "react-router-dom";
import { ShieldCheck } from "lucide-react";
import { icon } from "@/ui/theme";
import { isOperator } from "@/utils/operator";
import { blogHref } from "@/utils/blog-routes";

export function OperatorModeLink() {
  if (!isOperator()) return null;
  return (
    <Link className="bl-operator-link" to={blogHref.operator} aria-label="운영자 모드">
      <ShieldCheck size={icon.sm} aria-hidden /><span>운영자 모드</span>
    </Link>
  );
}
