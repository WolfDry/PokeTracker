import Link from "next/link";
import { LogoutIcon, UserIcon } from "@/shared/ui/icons";
import { signOutAction } from "@/features/auth/actions";
import { getCurrentUser } from "@/server/session";

/** Boutons ronds « Mon compte » et déconnexion pour la coque ; rien si personne n'est connecté. Lit la session → dans un <Suspense>. */
export async function UserButtons({ className }: { className?: string }) {
  const user = await getCurrentUser();
  if (!user) return null;
  return (
    <>
      <Link href="/compte" aria-label="Mon compte" title={`Mon compte (${user.name})`} className={className}>
        <UserIcon />
      </Link>
      <form action={signOutAction}>
        <button type="submit" aria-label="Se déconnecter" title="Déconnexion" className={className}>
          <LogoutIcon />
        </button>
      </form>
    </>
  );
}
