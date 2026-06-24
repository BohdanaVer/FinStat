package com.finstat.backend.import_excel;

import com.finstat.backend.import_excel.dto.TriageResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

@Service
@RequiredArgsConstructor
class MappingTriageService {

    private static final int FUZZY_THRESHOLD = 80;

    private final MappingRuleRepository mappingRuleRepository;
    private final DictionaryVariableRepository dictionaryVariableRepository;

    TriageResponse triage(Integer tableTypeId, List<String> rawHeaders) {
        List<TriageResponse.ExactMatch> exact = new ArrayList<>();
        List<TriageResponse.FuzzyMatch> fuzzy = new ArrayList<>();
        List<String> unmapped = new ArrayList<>();

        List<MappingRule> existingRules = mappingRuleRepository.findAllByTableTypeSettings_TableTypeId(tableTypeId);

        for (String rawHeader : rawHeaders) {
            Optional<MappingRule> exactRule = existingRules.stream()
                    .filter(r -> r.getRawExcelHeader().equals(rawHeader))
                    .findFirst();

            if (exactRule.isPresent()) {
                String systemKey = exactRule.get().getSystemKey();
                String shortName = dictionaryVariableRepository.findBySystemKey(systemKey)
                        .map(DictionaryVariable::getShortName)
                        .orElse(systemKey);
                exact.add(new TriageResponse.ExactMatch(rawHeader, systemKey, shortName));
                continue;
            }

            int bestSim = 0;
            MappingRule bestRule = null;
            for (MappingRule rule : existingRules) {
                int sim = similarity(rawHeader, rule.getRawExcelHeader());
                if (sim > bestSim) {
                    bestSim = sim;
                    bestRule = rule;
                }
            }

            if (bestSim >= FUZZY_THRESHOLD && bestRule != null) {
                String systemKey = bestRule.getSystemKey();
                String shortName = dictionaryVariableRepository.findBySystemKey(systemKey)
                        .map(DictionaryVariable::getShortName)
                        .orElse(systemKey);
                fuzzy.add(new TriageResponse.FuzzyMatch(rawHeader, systemKey, shortName, bestSim));
            } else {
                unmapped.add(rawHeader);
            }
        }

        return new TriageResponse(exact, fuzzy, unmapped);
    }

    private int similarity(String a, String b) {
        if (a == null || b == null) return 0;
        String s1 = a.toLowerCase().trim();
        String s2 = b.toLowerCase().trim();
        if (s1.equals(s2)) return 100;
        int dist = levenshtein(s1, s2);
        int maxLen = Math.max(s1.length(), s2.length());
        if (maxLen == 0) return 100;
        return (int) ((1.0 - (double) dist / maxLen) * 100);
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
