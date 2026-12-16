import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function asScore(value: unknown) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n) || n < 0 || n > 500) return null;
  return n;
}

function asName(value: unknown) {
  if (typeof value !== "string") return null;
  const name = value.replace(/\s+/g, " ").trim().slice(0, 24);
  if (name.length < 2) return null;
  return name;
}

function asId(value: unknown) {
  if (typeof value !== "string") return null;
  const id = value.trim();
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  return uuid.test(id) ? id : null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return json({ error: "Method not allowed" }, 405);
  }

  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return json({ error: "JSON inválido" }, 400);
    }

    const id = asId((body as Record<string, unknown>).id);
    const player_name = asName((body as Record<string, unknown>).player_name);
    const part1_score = asScore((body as Record<string, unknown>).part1_score);
    const part2_score = asScore((body as Record<string, unknown>).part2_score);

    if (!id || !player_name || part1_score === null || part2_score === null) {
      return json({ error: "Datos inválidos" }, 400);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceRoleKey) {
      return json({ error: "Configuración del servidor incompleta" }, 500);
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey);

    const { data: existingRows, error: selectError } = await supabase
      .from("leaderboard")
      .select("id,player_name,part1_score,part2_score,total_score")
      .eq("id", id)
      .limit(1);

    if (selectError) {
      console.error("submit-score select error:", selectError);
      return json({ error: "No se pudo leer el puntaje" }, 500);
    }

    const existing = Array.isArray(existingRows) ? existingRows[0] : null;

    if (!existing) {
      const { error: insertError } = await supabase
        .from("leaderboard")
        .insert({
          id,
          player_name,
          part1_score,
          part2_score,
        });

      if (insertError) {
        console.error("submit-score insert error:", insertError);
        return json({ error: "No se pudo guardar el puntaje" }, 500);
      }

      return json({ ok: true, mode: "insert" });
    }

    const nextPart1 = Math.max(Number(existing.part1_score) || 0, part1_score);
    const nextPart2 = Math.max(Number(existing.part2_score) || 0, part2_score);

    const { error: updateError } = await supabase
      .from("leaderboard")
      .update({
        player_name,
        part1_score: nextPart1,
        part2_score: nextPart2,
      })
      .eq("id", id);

    if (updateError) {
      console.error("submit-score update error:", updateError);
      return json({ error: "No se pudo actualizar el puntaje" }, 500);
    }

    return json({ ok: true, mode: "update" });
  } catch (error) {
    console.error("submit-score unexpected error:", error);
    return json({ error: "Error interno" }, 500);
  }
});
