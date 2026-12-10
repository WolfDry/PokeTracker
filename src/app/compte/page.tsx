import type { Metadata } from "next";
import { Suspense } from "react";
import { UpdateNameForm } from "@/features/auth/components/auth-forms";
import { PageHeader } from "@/shared/ui/page-header";
import { card, secondaryButton } from "@/shared/ui/ui";
import { signOutAction } from "@/features/auth/actions";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Mon compte" };

export default function Page() {
  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <PageHeader eyebrow="Profil" title="Mon compte" />
      <Suspense fallback={<AccountSkeleton />}>
        <Account />
      </Suspense>
    </div>
  );
}

const dateFr = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long" });

async function Account() {
  const user = await requireUser("/compte");
  return (
    <>
      <section className={`${card} p-6`}>
        <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-[auto_1fr]">
          <dt className="t-caption self-center">Adresse e-mail</dt>
          <dd>{user.email}</dd>
          <dt className="t-caption self-center">Membre depuis</dt>
          <dd>{dateFr.format(user.createdAt)}</dd>
        </dl>
      </section>

      <section className={`${card} space-y-4 p-6`}>
        <div className="space-y-1">
          <h2 className="t-h2">Modifier mon pseudo</h2>
          <p className="t-small text-ink-2">Il ne sert pas à te connecter.</p>
        </div>
        <UpdateNameForm currentName={user.name} />
      </section>

      <form action={signOutAction}>
        <button type="submit" className={secondaryButton}>
          Se déconnecter
        </button>
      </form>
    </>
  );
}

function AccountSkeleton() {
  return (
    <div aria-hidden className="animate-pulse space-y-8">
      <div className="h-28 rounded-lg bg-surface-2" />
      <div className="h-44 rounded-lg bg-surface-2" />
    </div>
  );
}
