package com.finstat.backend.import_excel;

import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
class SplittingService {

    private static final Pattern CODE_PATTERN = Pattern.compile("\\b([A-Z0-9]{4,6}(?:-\\d{2})?)\\b");

    record SplitResult(String[] codes, String rawText) {}

    SplitResult splitCodesFromRaw(String rawText) {
        if (rawText == null || rawText.isBlank()) {
            return new SplitResult(new String[0], "");
        }
        List<String> codes = new ArrayList<>();
        Matcher matcher = CODE_PATTERN.matcher(rawText);
        while (matcher.find()) {
            codes.add(matcher.group(1));
        }
        return new SplitResult(codes.toArray(new String[0]), rawText.trim());
    }

    String firstCode(String rawText) {
        if (rawText == null || rawText.isBlank()) return null;
        Matcher matcher = CODE_PATTERN.matcher(rawText);
        return matcher.find() ? matcher.group(1) : null;
    }

    String firstToken(String rawText) {
        if (rawText == null || rawText.isBlank()) return null;
        return rawText.trim().split("\\s+")[0];
    }
}
