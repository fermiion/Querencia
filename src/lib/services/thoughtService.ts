import { LEGACY_NAMESPACE } from "../legacyStorage";
import fs from "fs";
import path from "path";
import { supabaseServer, isSupabaseConfigured } from "../supabase";
import {
  computeContentHash,
  generateDeletionToken,
  hashDeletionToken,
  verifyDeletionToken,
} from "../normalization";

export type ReactionType = "hear_you" | "not_alone" | "warmth" | "understand";

export interface Thought {
  id: string;
  content: string;
  content_hash: string;
  category: string;
  status: "published" | "held" | "removed";
  created_at: string;
  published_at: string;
  deletion_token_hash: string;
  is_duplicate_acknowledged: boolean;
  is_demonstration?: boolean;
  reactions_count: {
    hear_you: number;
    not_alone: number;
    warmth: number;
    understand: number;
  };
}

export interface PublicThought {
  id: string;
  content: string;
  category: string;
  created_at: string;
  published_at: string;
  is_demonstration?: boolean;

}

export interface Report {
  id: string;
  thought_id: string;
  category: string;
  description: string;
  status: "pending" | "reviewed" | "dismissed" | "actioned";
  created_at: string;
}

export interface ModerationEvent {
  id: string;
  thought_id: string;
  moderation_category: string;
  decision: "approved" | "held" | "removed" | "dismissed";
  notes?: string;
  reviewed_at: string;
}

interface LocalStore {
  thoughts: Thought[];
  reports: Report[];
  moderationEvents: ModerationEvent[];
}

// Local JSON File Path for persistent local development fallback
const DATA_DIR = path.join(process.cwd(), ".data");
const STORE_FILE = path.join(DATA_DIR, "querencia-store.json");

function ensureLocalStore(): LocalStore {
  if (process.env.NODE_ENV === "production" && process.env.QUERENCIA_ALLOW_LOCAL_STORE !== "1") {
    throw new Error("A production database is required. Local storage is disabled.");
  }
  const previous = path.join(DATA_DIR, LEGACY_NAMESPACE + "-store.json");
  if (!fs.existsSync(STORE_FILE) && fs.existsSync(previous)) fs.renameSync(previous, STORE_FILE);
  if (!fs.existsSync(STORE_FILE)) {
    return { thoughts: [], reports: [], moderationEvents: [] };
  }
  const store: LocalStore = JSON.parse(fs.readFileSync(STORE_FILE, "utf8"));
  store.thoughts = store.thoughts.filter((thought) => !thought.is_demonstration);
  for (const thought of store.thoughts) {
    if (thought.category === LEGACY_NAMESPACE) thought.category = "querencia";
  }
  return store;
}

function saveLocalStore(store: LocalStore) {
  fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  const tempFile = path.join(DATA_DIR, crypto.randomUUID());
  fs.writeFileSync(tempFile, JSON.stringify(store, null, 2), { mode: 0o600 });
  try {
    fs.renameSync(tempFile, STORE_FILE);
  } finally {
    fs.rmSync(tempFile, { force: true });
  }
}

// Convert DB Thought to Public representation (stripping secret hash)
function toPublicThought(t: Thought): PublicThought {
  return {
    id: t.id,
    content: t.content,
    category: t.category,
    created_at: t.created_at,
    published_at: t.published_at,
    is_demonstration: t.is_demonstration,
  };
}

export class ThoughtService {
  /**
   * Returns current database connection status
   */
  static getStatus(): { isSupabase: boolean; provider: string } {
    return {
      isSupabase: isSupabaseConfigured,
      provider: isSupabaseConfigured ? "Supabase PostgreSQL" : "Local Persistent Engine",
    };
  }

  /**
   * Checks if an identical or normalized duplicate thought exists
   */
  static async checkDuplicate(content: string): Promise<boolean> {
    const hash = computeContentHash(content);

    if (isSupabaseConfigured && supabaseServer) {
      const { data, error } = await supabaseServer
        .from("thoughts")
        .select("id")
        .eq("content_hash", hash)
        .eq("status", "published")
        .limit(1);

      if (error) {
        throw new Error("Could not check duplicate content.");
      } else if (data && data.length > 0) {
        return true;
      }
      return false;
    }

    const store = ensureLocalStore();
    return store.thoughts.some(
      (t) => t.status === "published" && t.content_hash === hash
    );
  }

  /**
   * Submits a new anonymous thought
   */
  static async createThought(params: {
    ownerId?: string;
    content: string;
    category?: string;
    status?: "published" | "held";
    is_duplicate_acknowledged?: boolean;
  }): Promise<{ thought: PublicThought; deletionToken: string }> {
    const deletionToken = generateDeletionToken();
    const deletionTokenHash = hashDeletionToken(deletionToken);
    const contentHash = computeContentHash(params.content);
    const now = new Date().toISOString();
    const category = params.category || "querencia";
    const status = params.status || "published";

    if (isSupabaseConfigured && supabaseServer) {
      const { data, error } = await supabaseServer
        .from("thoughts")
        .insert({
          ...(params.ownerId ? {owner_id: params.ownerId} : {}),
          content: params.content,
          content_hash: contentHash,
          category,
          status,
          deletion_token_hash: deletionTokenHash,
          is_duplicate_acknowledged: params.is_duplicate_acknowledged || false,
          reactions_count: { hear_you: 0, not_alone: 0, warmth: 0, understand: 0 },
          created_at: now,
          published_at: now,
        })
        .select()
        .single();

      if (error) {
        throw new Error(`Failed to save thought to Supabase: ${error.message}`);
      }

      return {
        thought: toPublicThought(data as Thought),
        deletionToken,
      };
    }

    // Local fallback
    const store = ensureLocalStore();
    const newThought: Thought = {
      id: crypto.randomUUID ? crypto.randomUUID() : `thought_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`,
      content: params.content,
      content_hash: contentHash,
      category,
      status,
      created_at: now,
      published_at: now,
      deletion_token_hash: deletionTokenHash,
      is_duplicate_acknowledged: params.is_duplicate_acknowledged || false,
      reactions_count: { hear_you: 0, not_alone: 0, warmth: 0, understand: 0 },
    };

    store.thoughts.unshift(newThought);
    saveLocalStore(store);

    return {
      thought: toPublicThought(newThought),
      deletionToken,
    };
  }

  /**
   * Retrieves published thoughts with optional category filter & pagination
   */
  static async getThoughts(params: {
    page?: number;
    limit?: number;
    category?: string;
  }): Promise<{ thoughts: PublicThought[]; total: number; hasMore: boolean }> {
    const page = Math.max(1, params.page || 1);
    const limit = Math.min(50, Math.max(1, params.limit || 12));
    const offset = (page - 1) * limit;

    if (isSupabaseConfigured && supabaseServer) {
      let query = supabaseServer
        .from("thoughts")
        .select("id, content, category, created_at, published_at", {
          count: "exact",
        })
        .eq("status", "published")
        .order("created_at", { ascending: false });

      if (params.category && params.category !== "all") {
        query = query.eq("category", params.category);
      }

      const { data, count, error } = await query.range(offset, offset + limit - 1);

      if (error) {
        throw new Error("Could not load the published feed.");
      } else {
        const total = count || 0;
        return {
          thoughts: (data || []) as PublicThought[],
          total,
          hasMore: offset + (data?.length || 0) < total,
        };
      }
    }

    // Local fallback
    const store = ensureLocalStore();
    let filtered = store.thoughts.filter((t) => t.status === "published");

    if (params.category && params.category !== "all") {
      filtered = filtered.filter((t) => t.category === params.category);
    }

    filtered.sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );

    const total = filtered.length;
    const paginated = filtered.slice(offset, offset + limit);

    return {
      thoughts: paginated.map(toPublicThought),
      total,
      hasMore: offset + paginated.length < total,
    };
  }

  /**
   * Retrieves a single published thought by ID
   */
  static async getThoughtById(id: string): Promise<PublicThought | null> {
    if (isSupabaseConfigured && supabaseServer) {
      const { data, error } = await supabaseServer
        .from("thoughts")
        .select("id, content, category, created_at, published_at")
        .eq("id", id)
        .eq("status", "published")
        .maybeSingle();
      if (error) throw new Error("Could not load thought.");
      return (data as PublicThought) || null;
    }

    const store = ensureLocalStore();
    const found = store.thoughts.find((t) => t.id === id && t.status === "published");
    return found ? toPublicThought(found) : null;
  }

  /**
   * Increments a supportive reaction for a thought
   */
  static async addReaction(
    thoughtId: string,
    reactionType: ReactionType
  ): Promise<{ success: boolean; newCount: number }> {
    if (isSupabaseConfigured && supabaseServer) {
      const { data, error } = await supabaseServer.rpc("record_supportive_reaction", {
        p_thought_id: thoughtId,
        p_reaction_type: reactionType,
      });
      if (error) throw new Error("Could not record reaction.");
      return { success: typeof data === "number", newCount: typeof data === "number" ? data : 0 };
    }

    const store = ensureLocalStore();
    const thought = store.thoughts.find((t) => t.id === thoughtId && t.status === "published");
    if (!thought) return { success: false, newCount: 0 };

    if (!thought.reactions_count) {
      thought.reactions_count = { hear_you: 0, not_alone: 0, warmth: 0, understand: 0 };
    }

    thought.reactions_count[reactionType] =
      (thought.reactions_count[reactionType] || 0) + 1;
    saveLocalStore(store);

    return {
      success: true,
      newCount: thought.reactions_count[reactionType],
    };
  }

  /**
   * Submits a report for a thought
   */
  static async reportThought(params: {
    thoughtId: string;
    category: string;
    description?: string;
  }): Promise<{ success: boolean; reportId: string }> {
    const reportId = crypto.randomUUID ? crypto.randomUUID() : `rep_${Date.now()}`;
    const now = new Date().toISOString();

    if (isSupabaseConfigured && supabaseServer) {
      const { data, error } = await supabaseServer.rpc("record_thought_report", {
        p_thought_id: params.thoughtId,
        p_category: params.category,
        p_description: params.description || null,
      });
      if (error) throw new Error("Could not save report.");
      return { success: typeof data === "string", reportId: typeof data === "string" ? data : "" };
    }

    const store = ensureLocalStore();
    if (!store.thoughts.some((t) => t.id === params.thoughtId && t.status === "published")) return { success: false, reportId: "" };
    const newReport: Report = {
      id: reportId,
      thought_id: params.thoughtId,
      category: params.category,
      description: params.description || "",
      status: "pending",
      created_at: now,
    };

    store.reports.unshift(newReport);
    saveLocalStore(store);

    return { success: true, reportId };
  }

  /**
   * Securely deletes an anonymous thought using the author's deletion token
   */
  static async deleteThought(
    thoughtId: string,
    deletionToken: string
  ): Promise<{ success: boolean; message: string }> {
    if (!deletionToken) {
      return { success: false, message: "Deletion token is required." };
    }

    if (isSupabaseConfigured && supabaseServer) {
      const { data, error } = await supabaseServer
        .from("thoughts")
        .select("id, deletion_token_hash")
        .eq("id", thoughtId)
        .single();

      if (error || !data) {
        return { success: false, message: "Thought not found." };
      }

      const isValid = verifyDeletionToken(deletionToken, data.deletion_token_hash);
      if (!isValid) {
        return { success: false, message: "Invalid deletion key. Check your key and try again." };
      }

      const { error: deleteError, data: deleted } = await supabaseServer
        .from("thoughts")
        .delete()
        .eq("id", thoughtId)
        .eq("deletion_token_hash", data.deletion_token_hash)
        .select("id")
        .maybeSingle();
      if (deleteError || !deleted) throw new Error("Could not remove thought.");
      return { success: true, message: "Your thought has been removed." };
    }

    const store = ensureLocalStore();
    const index = store.thoughts.findIndex((t) => t.id === thoughtId);
    if (index === -1) {
      return { success: false, message: "Thought not found." };
    }

    const thought = store.thoughts[index];
    const isValid = verifyDeletionToken(deletionToken, thought.deletion_token_hash);
    if (!isValid) {
      return { success: false, message: "Invalid deletion key. Check your key and try again." };
    }

    // Permanently remove
    store.thoughts.splice(index, 1);
    store.reports = store.reports.filter((report) => report.thought_id !== thoughtId);
    saveLocalStore(store);

    return { success: true, message: "Your thought has been removed." };
  }

  /** Allows authors to remove even held thoughts using only their secret key. */
  static async deleteByToken(deletionToken: string): Promise<{ success: boolean }> {
    const tokenHash = hashDeletionToken(deletionToken);
    if (isSupabaseConfigured && supabaseServer) {
      const { data, error } = await supabaseServer.from("thoughts")
        .delete().eq("deletion_token_hash", tokenHash).select("id");
      if (error) throw new Error("Could not remove thought.");
      return { success: Boolean(data?.length) };
    }
    const thought = ensureLocalStore().thoughts.find((entry) =>
      verifyDeletionToken(deletionToken, entry.deletion_token_hash));
    if (!thought) return { success: false };
    return this.deleteThought(thought.id, deletionToken);
  }

  // ==============================================================
  // ADMIN & MODERATION METHODS
  // ==============================================================

  static async getAdminStats(): Promise<{
    totalPublished: number;
    pendingHeld: number;
    pendingReports: number;
    totalRemoved: number;
  }> {
    if (isSupabaseConfigured && supabaseServer) {
      const [pubRes, heldRes, repRes, remRes] = await Promise.all([
        supabaseServer.from("thoughts").select("id", { count: "exact", head: true }).eq("status", "published"),
        supabaseServer.from("thoughts").select("id", { count: "exact", head: true }).eq("status", "held"),
        supabaseServer.from("reports").select("id", { count: "exact", head: true }).eq("status", "pending"),
        supabaseServer.from("thoughts").select("id", { count: "exact", head: true }).eq("status", "removed"),
      ]);

      if ([pubRes, heldRes, repRes, remRes].some((res) => res.error)) throw new Error("Could not load statistics.");
      return {
        totalPublished: pubRes.count || 0,
        pendingHeld: heldRes.count || 0,
        pendingReports: repRes.count || 0,
        totalRemoved: remRes.count || 0,
      };
    }

    const store = ensureLocalStore();
    return {
      totalPublished: store.thoughts.filter((t) => t.status === "published").length,
      pendingHeld: store.thoughts.filter((t) => t.status === "held").length,
      pendingReports: store.reports.filter((r) => r.status === "pending").length,
      totalRemoved: store.thoughts.filter((t) => t.status === "removed").length,
    };
  }

  static async getModerationQueue(): Promise<{
    heldThoughts: PublicThought[];
    reports: (Report & { thought?: PublicThought })[];
  }> {
    if (isSupabaseConfigured && supabaseServer) {
      const { data: held, error: heldError } = await supabaseServer
        .from("thoughts")
        .select("id, content, category, created_at, published_at")
        .eq("status", "held")
        .order("created_at", { ascending: false });

      const { data: reports, error: reportError } = await supabaseServer
        .from("reports")
        .select("*, thoughts(id, content, category, created_at, published_at)")
        .eq("status", "pending")
        .order("created_at", { ascending: false });

      if (heldError || reportError) throw new Error("Could not load moderation queue.");
      const formattedReports = (reports || []).map(({ thoughts, ...r }) => ({
        ...r,
        thought: thoughts as unknown as PublicThought | undefined,
      }));

      return {
        heldThoughts: (held || []) as PublicThought[],
        reports: formattedReports,
      };
    }

    const store = ensureLocalStore();
    const heldThoughts = store.thoughts.filter((t) => t.status === "held").map(toPublicThought);
    const reports = store.reports
      .filter((r) => r.status === "pending")
      .map((r) => {
        const thought = store.thoughts.find((t) => t.id === r.thought_id);
        return {
          ...r,
          thought: thought ? toPublicThought(thought) : undefined,
        };
      });

    return { heldThoughts, reports };
  }

  static async applyModerationAction(params: {
    thoughtId: string;
    decision: "approved" | "removed" | "held";
    notes?: string;
  }): Promise<{ success: boolean }> {
    const now = new Date().toISOString();

    if (isSupabaseConfigured && supabaseServer) {
      const { data, error } = await supabaseServer.rpc("apply_thought_moderation", {
        p_thought_id: params.thoughtId,
        p_decision: params.decision,
        p_notes: params.notes || null,
      });
      if (error) throw new Error("Could not update thought.");
      return { success: data === true };
    }

    const store = ensureLocalStore();
    const thought = store.thoughts.find((t) => t.id === params.thoughtId);
    if (!thought) return { success: false };
    if (thought) {
      thought.status = params.decision === "approved" ? "published" : params.decision;
      store.moderationEvents.unshift({
        id: crypto.randomUUID ? crypto.randomUUID() : `mod_${Date.now()}`,
        thought_id: params.thoughtId,
        moderation_category: "admin_decision",
        decision: params.decision,
        notes: params.notes,
        reviewed_at: now,
      });
      saveLocalStore(store);
    }

    return { success: true };
  }

  static async resolveReport(params: {
    reportId: string;
    action: "dismiss" | "remove_content";
    notes?: string;
  }): Promise<{ success: boolean }> {
    const status = params.action === "dismiss" ? "dismissed" : "actioned";

    if (isSupabaseConfigured && supabaseServer) {
      const { data, error } = await supabaseServer.rpc("resolve_thought_report", {
        p_report_id: params.reportId,
        p_action: params.action,
        p_notes: params.notes || null,
      });
      if (error) throw new Error("Could not resolve report.");
      return { success: data === true };
    }

    const store = ensureLocalStore();
    const rep = store.reports.find((r) => r.id === params.reportId && r.status === "pending");
    if (!rep) return { success: false };
    if (rep) {
      rep.status = status;
      if (params.action === "remove_content") {
        const thought = store.thoughts.find((t) => t.id === rep.thought_id);
        if (thought) {
          thought.status = "removed";
          store.moderationEvents.unshift({
            id: crypto.randomUUID(), thought_id: thought.id, moderation_category: "report",
            decision: "removed", notes: params.notes, reviewed_at: new Date().toISOString(),
          });
        }
      }
      saveLocalStore(store);
    }

    return { success: true };
  }
}
