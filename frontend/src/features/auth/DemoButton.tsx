/**
 * "Try a demo account": asks the backend for a private, pre-filled demo account
 * and signs the visitor straight into it. No password is involved; the backend
 * deletes the account after 24 hours.
 */
import { Sparkles } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "../../components/ui/Button";
import { useToast } from "../../components/ui/Overlays";
import { useErrorMessage } from "../../components/ui/States";
import { useI18n } from "../../localization/I18nProvider";
import { authApi } from "../../services/api";
import type { ApiError } from "../../services/apiClient";
import { useSignIn } from "./AuthContext";

export function DemoButton({
  variant = "secondary",
  block,
}: {
  variant?: "secondary" | "ghost";
  block?: boolean;
}) {
  const { t } = useI18n();
  const signIn = useSignIn();
  const navigate = useNavigate();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const [busy, setBusy] = useState(false);

  async function start() {
    if (busy) return;
    setBusy(true);
    try {
      const user = await authApi.demo();
      // The demo is created in the current language, so keep it.
      signIn(user, false);
      navigate("/dashboard", { replace: true });
    } catch (error) {
      toast(errorMessage(error as ApiError), "error");
      setBusy(false);
    }
  }

  return (
    <Button
      variant={variant}
      block={block}
      loading={busy}
      icon={<Sparkles size={18} aria-hidden="true" />}
      onClick={start}
    >
      {t("demo.try")}
    </Button>
  );
}
