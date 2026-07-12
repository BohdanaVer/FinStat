package com.finstat.backend.report_constructor;

import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class RefGraphUtilsTest {

    private record Item(UUID id, String label) {}

    @Test
    void ordersItemsAfterTheirDependencies() {
        UUID a = UUID.randomUUID(), b = UUID.randomUUID(), c = UUID.randomUUID();
        List<Item> items = List.of(new Item(a, "a"), new Item(b, "b"), new Item(c, "c"));
        // a depends on b, b depends on c → expected order: c, b, a
        Map<UUID, Set<UUID>> deps = new HashMap<>();
        deps.put(a, Set.of(b));
        deps.put(b, Set.of(c));

        List<Item> ordered = RefGraphUtils.topoSort(items, Item::id, deps);

        assertEquals(List.of(c, b, a), ordered.stream().map(Item::id).toList());
    }

    @Test
    void throwsOnCycle() {
        UUID a = UUID.randomUUID(), b = UUID.randomUUID();
        List<Item> items = List.of(new Item(a, "a"), new Item(b, "b"));
        Map<UUID, Set<UUID>> deps = new HashMap<>();
        deps.put(a, Set.of(b));
        deps.put(b, Set.of(a));

        assertThrows(ResponseStatusException.class, () -> RefGraphUtils.topoSort(items, Item::id, deps));
    }

    @Test
    void collectsRefColumnIdsFromNestedAst() {
        UUID refId = UUID.randomUUID();
        Map<String, Object> refNode = new HashMap<>();
        refNode.put("type", "REF");
        refNode.put("columnId", refId.toString());
        Map<String, Object> add = new HashMap<>();
        add.put("type", "ADD");
        add.put("operands", List.of(refNode, Map.of("type", "NUM", "value", "1")));

        Set<UUID> out = new java.util.HashSet<>();
        RefGraphUtils.collectRefs(add, out);

        assertEquals(Set.of(refId), out);
    }
}
