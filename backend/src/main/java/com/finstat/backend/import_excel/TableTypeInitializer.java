package com.finstat.backend.import_excel;

import lombok.RequiredArgsConstructor;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Component
@RequiredArgsConstructor
class TableTypeInitializer {

    static final String CODE_ROZSHYFROVKA = "ROZSHYFROVKA";
    static final String CODE_ZVIT = "ZVIT";
    static final String CODE_PERERAKHUNOK = "PERERAKHUNOK";

    private final TableTypeSettingsRepository tableTypeRepo;
    private final DictionaryVariableRepository dictionaryRepo;

    @EventListener(ApplicationReadyEvent.class)
    @Transactional
    void seed() {
        seedTableTypes();
        seedDictionary();
    }

    private void seedTableTypes() {
        List.of(
            buildType(CODE_ROZSHYFROVKA, "Розшифровка"),
            buildType(CODE_ZVIT, "Звіт"),
            buildType(CODE_PERERAKHUNOK, "Перерахунок")
        ).forEach(t -> {
            if (!tableTypeRepo.existsByCode(t.getCode())) tableTypeRepo.save(t);
        });
    }

    private void seedDictionary() {
        // Статичні поля medical_cases (Core SQL) — мають бути в dropdown одразу
        List.of(
            dict("id_emz",                  "ID ЕМЗ",                          "STRING"),
            dict("report_year",             "Рік звіту",                       "NUMBER"),
            dict("report_month",            "Місяць звіту",                    "NUMBER"),
            dict("package_code",            "Пакет медичної допомоги",         "STRING"),
            dict("service_code",            "Код послуги",                     "STRING"),
            dict("treatment_duration",      "Тривалість лікування (днів)",     "NUMBER"),
            dict("interventions_codes",     "Коди втручань",                   "STRING"),
            dict("main_diagnosis",          "Основний діагноз",                "STRING"),
            dict("stat_inclusion",          "Включено до статистики",          "BOOLEAN"),
            dict("report_inclusion",        "Включено до звіту",               "BOOLEAN"),
            dict("doctor_name",             "Лікар",                           "STRING"),
            dict("start_date",              "Дата початку лікування",          "STRING"),
            dict("end_date",               "Дата завершення лікування",        "STRING"),
            dict("report_payable_amount",   "Сума до сплати (НСЗУ)",           "NUMBER"),
            dict("eso_date",                "Внесено до ЕСОЗ",                 "STRING"),
            // Статичні поля case_adjustments (Перерахунок)
            dict("id_emz_ref",              "ID ЕМЗ (посилання)",              "STRING"),
            dict("amount",                  "Сума перерахунку",                "NUMBER"),
            dict("reason",                  "Причина перерахунку",             "STRING"),
            dict("package_code_adj",        "Пакет (перерахунок)",             "STRING"),
            dict("service_code_adj",        "Код послуги (перерахунок)",       "STRING"),
            // Сирі тексти з Excel (зберігаються в dynamic_data)
            dict("package_raw",             "Пакет (оригінал з Excel)",        "STRING"),
            dict("service_raw",             "Послуга (оригінал з Excel)",      "STRING"),
            dict("interventions_raw",       "Втручання (оригінал з Excel)",    "STRING"),
            dict("main_diagnosis_raw",      "Діагноз (оригінал з Excel)",      "STRING")
        ).forEach(v -> {
            if (dictionaryRepo.findBySystemKey(v.getSystemKey()).isEmpty()) {
                dictionaryRepo.save(v);
            }
        });
    }

    private TableTypeSettings buildType(String code, String name) {
        TableTypeSettings t = new TableTypeSettings();
        t.setCode(code);
        t.setName(name);
        t.setHeaderRowIndex(0);
        return t;
    }

    private DictionaryVariable dict(String systemKey, String shortName, String dataType) {
        DictionaryVariable v = new DictionaryVariable();
        v.setSystemKey(systemKey);
        v.setShortName(shortName);
        v.setDataType(dataType);
        return v;
    }
}
