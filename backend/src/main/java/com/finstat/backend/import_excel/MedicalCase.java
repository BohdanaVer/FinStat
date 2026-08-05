package com.finstat.backend.import_excel;

import io.hypersistence.utils.hibernate.type.json.JsonBinaryType;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.Type;
import org.springframework.data.domain.Persistable;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

@Entity
@Table(name = "medical_cases")
@Getter
@Setter
public class MedicalCase implements Persistable<UUID> {

    @Id
    private UUID id;

    @Transient
    private boolean isNew = true;

    @PrePersist
    void prePersist() { if (id == null) id = UUID.randomUUID(); }

    @PostLoad
    void postLoad() { this.isNew = false; }

    @Column(name = "id_emz", unique = true, nullable = false, length = 100)
    private String idEmz;

    @Column(name = "report_year")
    private Integer reportYear;

    @Column(name = "report_month")
    private Integer reportMonth;

    @Column(name = "package_code", length = 20)
    private String packageCode;

    @Column(name = "service_code", length = 20)
    private String serviceCode;

    @Column(name = "treatment_duration")
    private Integer treatmentDuration;

    @Column(name = "interventions_codes", columnDefinition = "text[]")
    private String[] interventionsCodes;

    @Column(name = "main_diagnosis", length = 50)
    private String mainDiagnosis;

    @Column(name = "stat_inclusion")
    private Boolean statInclusion;

    @Column(name = "report_inclusion")
    private Boolean reportInclusion;

    @Column(name = "doctor_name", length = 255)
    private String doctorName;

    /** Лікар із Кадрів, змапований при імпорті (null = не змапований). Відображаємо ПІБ, не id. */
    @Column(name = "doctor_id")
    private UUID doctorId;

    @Column(name = "start_date")
    private LocalDateTime startDate;

    @Column(name = "end_date")
    private LocalDateTime endDate;

    @Column(name = "report_payable_amount", precision = 15, scale = 2)
    private BigDecimal reportPayableAmount;

    @Column(name = "eso_date")
    private LocalDateTime esoDate;

    @Type(JsonBinaryType.class)
    @Column(name = "dynamic_data", columnDefinition = "jsonb")
    private Map<String, Object> dynamicData = new HashMap<>();

    public Map<String, Object> toCoreFieldMap() {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("id_emz",                 idEmz);
        map.put("report_year",            reportYear);
        map.put("report_month",           reportMonth);
        map.put("package_code",           packageCode);
        map.put("service_code",           serviceCode);
        map.put("treatment_duration",     treatmentDuration);
        map.put("interventions_codes",    interventionsCodes);
        map.put("main_diagnosis",         mainDiagnosis);
        map.put("stat_inclusion",         statInclusion);
        map.put("report_inclusion",       reportInclusion);
        map.put("doctor_name",            doctorName);
        map.put("start_date",             startDate);
        map.put("end_date",               endDate);
        map.put("report_payable_amount",  reportPayableAmount);
        map.put("eso_date",               esoDate);
        return map;
    }
}
