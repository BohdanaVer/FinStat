package com.finstat.backend.report_constructor;

import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;

/**
 * Shared REF-graph helpers: collect the ids targeted by REF nodes inside a formula AST, and
 * topologically order a set of items so each item comes after every item it (transitively)
 * depends on. Used by the per-case report engine (column REF) and the aggregate report engine
 * (aggregate-column REF) — both compile REF the same way (see FormulaCompiler.refVar).
 */
final class RefGraphUtils {

    private RefGraphUtils() {}

    /** Collect the ids referenced by REF nodes anywhere in a formula AST. */
    static void collectRefs(Object node, Set<UUID> out) {
        if (node instanceof Map<?, ?> map) {
            if ("REF".equals(String.valueOf(map.get("type")))) {
                Object cid = map.get("columnId");
                if (cid != null) {
                    try { out.add(UUID.fromString(cid.toString())); } catch (IllegalArgumentException ignored) { /* skip malformed */ }
                }
            }
            map.values().forEach(v -> collectRefs(v, out));
        } else if (node instanceof List<?> list) {
            list.forEach(v -> collectRefs(v, out));
        }
    }

    /** Orders {@code items} so every item comes after the items (by id) it depends on. Throws on a cycle. */
    static <T> List<T> topoSort(List<T> items, Function<T, UUID> idOf, Map<UUID, Set<UUID>> deps) {
        Map<UUID, T> byId = new LinkedHashMap<>();
        for (T item : items) byId.put(idOf.apply(item), item);
        List<T> ordered = new ArrayList<>();
        Set<UUID> done = new HashSet<>();
        Set<UUID> onStack = new HashSet<>();
        for (T item : items) visit(idOf.apply(item), byId, deps, done, onStack, ordered);
        return ordered;
    }

    private static <T> void visit(UUID id, Map<UUID, T> byId, Map<UUID, Set<UUID>> deps,
                                  Set<UUID> done, Set<UUID> onStack, List<T> ordered) {
        if (done.contains(id)) return;
        if (!onStack.add(id)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Циклічне посилання між колонками");
        }
        for (UUID dep : deps.getOrDefault(id, Set.of())) {
            if (byId.containsKey(dep)) visit(dep, byId, deps, done, onStack, ordered);
        }
        onStack.remove(id);
        done.add(id);
        T item = byId.get(id);
        if (item != null) ordered.add(item);
    }
}
