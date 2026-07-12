package com.finstat.backend.hr;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.UncheckedIOException;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;

/**
 * Засіває довідник професій із {@code hr/professions.tsv} — вивантаження аркуша
 * "Технічна інформація" Excel-файлу НСЗУ.
 * <p>
 * Зберігаються лише необраховувані вхідні дані: назва, норма на день,
 * тривалість лікування, ознака поліклініки. Колонка "план на 1 ставку" не
 * зберігається — вона залежить від робочих днів місяця і рахується на льоту.
 * <p>
 * Ідемпотентно: професія з такою назвою пропускається, тож ручні правки норм
 * не перезаписуються при рестарті.
 */
@Component
@RequiredArgsConstructor
@Slf4j
class ProfessionInitializer implements ApplicationRunner {

    private static final String RESOURCE = "hr/professions.tsv";

    /** Норми діють від початку часів, щоб будь-який місяць резолвився. */
    private static final String BEGINNING = "0000-01";

    private final ProfessionRepository professionRepo;
    private final ProfessionNormPeriodRepository normPeriodRepo;

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        int created = 0;
        int skipped = 0;

        try (BufferedReader reader = new BufferedReader(
                new InputStreamReader(new ClassPathResource(RESOURCE).getInputStream(), StandardCharsets.UTF_8))) {

            String line;
            int lineNo = 0;
            while ((line = reader.readLine()) != null) {
                lineNo++;
                if (line.isBlank() || line.startsWith("#")) continue;

                String[] parts = line.split("\t");
                if (parts.length != 4) {
                    log.warn("professions.tsv:{} — очікується 4 колонки, отримано {}. Рядок пропущено.",
                            lineNo, parts.length);
                    continue;
                }

                String name = parts[0].trim();
                if (professionRepo.existsByName(name)) {
                    skipped++;
                    continue;
                }

                Profession profession = new Profession();
                profession.setName(name);
                Profession saved = professionRepo.save(profession);

                ProfessionNormPeriod norm = new ProfessionNormPeriod();
                norm.setProfessionId(saved.getId());
                norm.setValidFrom(BEGINNING);
                norm.setValidTo(null);
                norm.setDailyNorm(new BigDecimal(parts[1].trim()));
                norm.setTreatmentDuration(new BigDecimal(parts[2].trim()));
                norm.setMultiplyByDays(Boolean.parseBoolean(parts[3].trim()));
                normPeriodRepo.save(norm);
                created++;
            }
        } catch (IOException e) {
            throw new UncheckedIOException("Не вдалося прочитати " + RESOURCE, e);
        }

        if (created > 0) {
            log.info("Довідник професій: створено {}, пропущено (вже існують) {}", created, skipped);
        }
    }
}
