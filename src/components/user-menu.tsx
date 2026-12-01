import { LogoutIcon } from "@/components/icons";
import { signOutAction } from "@/lib/auth-actions";
import { getCurrentUser } from "@/lib/session";

/** Bouton rond de déconnexion pour la coque ; rien si personne n'est connecté. Lit la session → dans un <Suspense>. */
export async function SignOutButton({ className }: { className?: string }) {
  if (!(await getCurrentUser())) return null;
  return (
    <form action={signOutAction}>
      <button type="submit" aria-label="Se déconnecter" title="Déconnexion" className={className}>
        <LogoutIcon />
      </button>
    </form>
  );
}
