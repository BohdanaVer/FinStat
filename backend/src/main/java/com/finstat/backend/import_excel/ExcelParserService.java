package com.finstat.backend.import_excel;

import lombok.extern.slf4j.Slf4j;
import org.apache.poi.ss.usermodel.*;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.*;

@Slf4j
@Service
class ExcelParserService {

    List<List<String>> getPreviewRows(MultipartFile file, int count) {
        List<List<String>> result = new ArrayList<>();
        try (Workbook wb = WorkbookFactory.create(file.getInputStream())) {
            Sheet sheet = wb.getSheetAt(0);
            int maxRow = Math.min(count, sheet.getLastRowNum() + 1);
            for (int i = 0; i < maxRow; i++) {
                result.add(readRow(sheet.getRow(i)));
            }
        } catch (IOException e) {
            log.error("Excel preview failed", e);
            throw new RuntimeException("Не вдалося прочитати файл Excel", e);
        }
        return result;
    }

    List<Map<String, String>> parseFromRow(MultipartFile file, int headerRowIndex) {
        List<Map<String, String>> result = new ArrayList<>();
        try (Workbook wb = WorkbookFactory.create(file.getInputStream())) {
            Sheet sheet = wb.getSheetAt(0);
            Row headerRow = sheet.getRow(headerRowIndex);
            if (headerRow == null) return result;

            List<String> headers = readRow(headerRow);

            for (int i = headerRowIndex + 1; i <= sheet.getLastRowNum(); i++) {
                Row row = sheet.getRow(i);
                if (row == null) continue;
                Map<String, String> rowMap = new LinkedHashMap<>();
                for (int col = 0; col < headers.size(); col++) {
                    String header = headers.get(col);
                    if (header == null || header.isBlank()) continue;
                    Cell cell = row.getCell(col, Row.MissingCellPolicy.RETURN_BLANK_AS_NULL);
                    rowMap.put(header, cell == null ? "" : formatCell(cell));
                }
                if (!rowMap.values().stream().allMatch(String::isBlank)) {
                    result.add(rowMap);
                }
            }
        } catch (IOException e) {
            log.error("Excel parse failed", e);
            throw new RuntimeException("Не вдалося розпарсити файл Excel", e);
        }
        return result;
    }

    List<String> extractHeaders(MultipartFile file, int headerRowIndex) {
        try (Workbook wb = WorkbookFactory.create(file.getInputStream())) {
            Sheet sheet = wb.getSheetAt(0);
            Row headerRow = sheet.getRow(headerRowIndex);
            return headerRow == null ? List.of() : readRow(headerRow).stream()
                    .filter(h -> h != null && !h.isBlank())
                    .toList();
        } catch (IOException e) {
            log.error("Excel header extraction failed", e);
            throw new RuntimeException("Не вдалося прочитати заголовки Excel", e);
        }
    }

    private List<String> readRow(Row row) {
        if (row == null) return List.of();
        List<String> cells = new ArrayList<>();
        for (int col = 0; col <= row.getLastCellNum(); col++) {
            Cell cell = row.getCell(col, Row.MissingCellPolicy.RETURN_BLANK_AS_NULL);
            cells.add(cell == null ? "" : formatCell(cell));
        }
        return cells;
    }

    private String formatCell(Cell cell) {
        return switch (cell.getCellType()) {
            case STRING -> cell.getStringCellValue().trim();
            case NUMERIC -> DateUtil.isCellDateFormatted(cell)
                    ? cell.getLocalDateTimeCellValue().toString()
                    : String.valueOf(cell.getNumericCellValue());
            case BOOLEAN -> String.valueOf(cell.getBooleanCellValue());
            case FORMULA -> {
                try { yield String.valueOf(cell.getNumericCellValue()); }
                catch (Exception e) { yield cell.getStringCellValue().trim(); }
            }
            default -> "";
        };
    }
}
