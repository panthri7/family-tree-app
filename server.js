import express from "express";
import path from "path";
import { fileURLToPath } from "url";

const app = express();
app.use(express.json({ limit: "2mb" }));

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_KEY; // use Publishable (anon) key

function mustHaveEnv() {
  if (!SUPABASE_URL || !SUPABASE_KEY) {
    throw new Error("Missing SUPABASE_URL or SUPABASE_KEY env vars");
  }
}

async function sbFetch(url, options = {}) {
  mustHaveEnv();
  const res = await fetch(url, {
    ...options,
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });

  // helpful error text from Supabase if anything fails
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Supabase error ${res.status}: ${txt}`);
  }
  return res;
}

// Get tree
app.get("/api/tree", async (req, res) => {
  try {
    // we store the whole tree in row id=1
    const r = await sbFetch(`${SUPABASE_URL}/rest/v1/family_tree?select=data&id=eq.1`);
    const rows = await r.json();

    // If row doesn't exist yet, create default
    if (!rows.length) {
      const defaultTree = {
        version: 1,
        lastUpdated: new Date().toISOString(),
        rootId: "p1",
        people: {
          p1: {
            id: "p1",
            name: "Root Person",
            gender: "",
            birthYear: "",
            deathYear: "",
            spouseIds: ["p2"],
            childIds: [],
            parentIds: []
          },
          p2: {
            id: "p2",
            name: "Spouse",
            gender: "",
            birthYear: "",
            deathYear: "",
            spouseIds: ["p1"],
            childIds: [],
            parentIds: []
          }
        }
      };

      await sbFetch(`${SUPABASE_URL}/rest/v1/family_tree`, {
        method: "POST",
        headers: { Prefer: "return=minimal" },
        body: JSON.stringify([{ id: 1, data: defaultTree }]),
      });

      return res.json(defaultTree);
    }

    return res.json(rows[0].data);
  } catch (e) {
    res.status(500).json({ error: String(e.message || e) });
  }
});

// Save tree
app.post("/api/tree", async (req, res) => {
  try {
    const tree = req.body;
    if (!tree || !tree.rootId || !tree.people) {
      return res.status(400).json({ error: "Invalid tree payload" });
    }
    tree.lastUpdated = new Date().toISOString();

    await sbFetch(`${SUPABASE_URL}/rest/v1/family_tree?id=eq.1`, {
      method: "PATCH",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({ data: tree }),
    });

    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: String(e.message || e) });
  }
});

// Serve your UI
app.use(express.static(path.join(__dirname, "public")));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Running on :${PORT}`));
