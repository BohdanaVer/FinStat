package com.finstat.backend.import_excel;

import com.finstat.backend.hr.HrService;
import com.finstat.backend.hr.dto.DoctorDirectoryDto;
import com.finstat.backend.hr.dto.DoctorRefDto;
import com.finstat.backend.import_excel.dto.DoctorTriageResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@Service
@RequiredArgsConstructor
class DoctorMappingService {

    private static final int FUZZY_THRESHOLD = 75;

    private final DoctorMappingRuleRepository ruleRepo;
    private final HrService hrService;

    /**
     * Тріаж списку сирих ПІБ:
     * - точний збіг зі збереженим правилом → exact (авто);
     * - інакше найкращий нечіткий збіг зі збереженими правилами АБО з ПІБ лікарів Кадрів
     *   (щоб перший імпорт теж пропонував) → fuzzy;
     * - інакше → unmapped.
     */
    DoctorTriageResponse triage(List<String> rawNames) {
        List<DoctorMappingRule> rules = ruleRepo.findAll();
        List<DoctorRefDto> doctors = flatten(hrService.getDoctorDirectory());
        Map<UUID, String> nameById = new LinkedHashMap<>();
        for (DoctorRefDto d : doctors) nameById.put(d.id(), d.fullName());

        List<DoctorTriageResponse.ExactMatch> exact = new ArrayList<>();
        List<DoctorTriageResponse.FuzzyMatch> fuzzy = new ArrayList<>();
        List<String> unmapped = new ArrayList<>();

        for (String raw : rawNames) {
            Optional<DoctorMappingRule> exactRule = rules.stream()
                    .filter(r -> r.getRawName().equalsIgnoreCase(raw))
                    .findFirst();
            if (exactRule.isPresent()) {
                UUID docId = exactRule.get().getDoctorId();
                String name = nameById.get(docId);
                if (name != null) {
                    exact.add(new DoctorTriageResponse.ExactMatch(raw, docId, name));
                    continue;
                }
                // Лікаря видалено з Кадрів — трактуємо як несумапований.
            }

            int bestSim = 0;
            UUID bestId = null;
            String bestName = null;

            // Нечіткий збіг зі збереженими правилами (їхній лікар).
            for (DoctorMappingRule r : rules) {
                int sim = similarity(raw, r.getRawName());
                if (sim > bestSim && nameById.containsKey(r.getDoctorId())) {
                    bestSim = sim; bestId = r.getDoctorId(); bestName = nameById.get(r.getDoctorId());
                }
            }
            // Нечіткий збіг напряму з ПІБ лікарів Кадрів.
            for (DoctorRefDto d : doctors) {
                int sim = similarity(raw, d.fullName());
                if (sim > bestSim) {
                    bestSim = sim; bestId = d.id(); bestName = d.fullName();
                }
            }

            if (bestSim >= FUZZY_THRESHOLD && bestId != null) {
                fuzzy.add(new DoctorTriageResponse.FuzzyMatch(raw, bestId, bestName, bestSim));
            } else {
                unmapped.add(raw);
            }
        }
        return new DoctorTriageResponse(exact, fuzzy, unmapped);
    }

    private static List<DoctorRefDto> flatten(DoctorDirectoryDto dir) {
        List<DoctorRefDto> all = new ArrayList<>();
        dir.departments().forEach(d -> all.addAll(d.doctors()));
        all.addAll(dir.unassigned());
        return all;
    }

    private int similarity(String a, String b) {
        if (a == null || b == null) return 0;
        String s1 = a.toLowerCase().trim();
        String s2 = b.toLowerCase().trim();
        if (s1.equals(s2)) return 100;
        // Максимум із двох метрик: посимвольна (Левенштейн) та за токенами (прізвище + ініціали).
        int lev;
        int dist = levenshtein(s1, s2);
        int maxLen = Math.max(s1.length(), s2.length());
        lev = maxLen == 0 ? 100 : (int) ((1.0 - (double) dist / maxLen) * 100);
        return Math.max(lev, tokenScore(s1, s2));
    }

    /**
     * Збіг за токенами для формату «Прізвище І.Б.» ↔ «Прізвище Ім'я По-батькові».
     * Прізвище має збігатися повністю; ініціал звіряємо з першою літерою відповідного
     * токена, повний токен — цілком. Повертає 96 при повному збігу, інакше 0.
     */
    private int tokenScore(String a, String b) {
        String[] ta = a.split("[^\\p{L}]+");
        String[] tb = b.split("[^\\p{L}]+");
        List<String> la = new ArrayList<>();
        List<String> lb = new ArrayList<>();
        for (String t : ta) if (!t.isBlank()) la.add(t);
        for (String t : tb) if (!t.isBlank()) lb.add(t);
        if (la.isEmpty() || lb.isEmpty()) return 0;
        if (!la.get(0).equals(lb.get(0))) return 0; // прізвище (перший токен) має збігатися

        int n = Math.max(la.size(), lb.size());
        for (int i = 1; i < n; i++) {
            String x = i < la.size() ? la.get(i) : null;
            String y = i < lb.size() ? lb.get(i) : null;
            if (x == null || y == null) continue; // «Прізвище» ↔ «Прізвище Ім'я» — не конфлікт
            if (x.length() == 1 || y.length() == 1) {
                if (x.charAt(0) != y.charAt(0)) return 0; // ініціал не збігається
            } else if (!x.equals(y)) {
                return 0; // повні токени різні
            }
        }
        return 96;
    }

    private int levenshtein(String a, String b) {
        int[] prev = new int[b.length() + 1];
        for (int j = 0; j <= b.length(); j++) prev[j] = j;
        for (int i = 1; i <= a.length(); i++) {
            int[] curr = new int[b.length() + 1];
            curr[0] = i;
            for (int j = 1; j <= b.length(); j++) {
                int cost = a.charAt(i - 1) == b.charAt(j - 1) ? 0 : 1;
                curr[j] = Math.min(Math.min(curr[j - 1] + 1, prev[j] + 1), prev[j - 1] + cost);
            }
            prev = curr;
        }
        return prev[b.length()];
    }
}
