import { Shell } from "@/components/Shell";
import { getDb } from "@/db";
import { hoyBogota } from "@/lib/fecha";
import { StoreProvider } from "@/lib/store";
import { cargarDatos } from "@/modules/lectura";
import { actorActual, etapaActual, proyectoActual } from "@/server/sesion";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const actor = await actorActual();
  const proyectoId = await proyectoActual(actor);
  const datos = await cargarDatos(getDb(), actor, proyectoId, hoyBogota(), await etapaActual());
  return (
    <StoreProvider datos={datos}>
      <Shell>{children}</Shell>
    </StoreProvider>
  );
}
