import { Redirect, type Href } from "expo-router";
import { useEffect, useState } from "react";

import { esAdmin, hasStoredSession } from "@/services/auth";

async function getRutaInicial(): Promise<Href> {
  if (!(await hasStoredSession())) return "/login";
  return (await esAdmin()) ? "/tecnicos" : "/rutas";
}

export default function IndexScreen() {
  const [destino, setDestino] = useState<Href | null>(null);

  useEffect(() => {
    getRutaInicial()
      .then(setDestino)
      .catch(() => setDestino("/login"));
  }, []);

  return destino ? <Redirect href={destino} /> : null;
}
