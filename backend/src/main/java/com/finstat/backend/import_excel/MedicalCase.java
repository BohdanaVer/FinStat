package com.finstat.backend.import_excel;

import io.hypersistence.utils.hibernate.type.json.JsonBinaryType;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.Type;
import org.hibernate.annotations.UuidGenerator;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

@Entity
@Table(name = "medical_cases")
@Getter
@Setter
public class MedicalCase {

    @Id
    @UuidGenerator
    private UUID id;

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

    @Column(name = "stat_inclusion", length = 50)
    private String statInclusion;

    @Column(name = "report_inclusion", length = 50)
    private String reportInclusion;

    @Column(name = "doctor_name", length = 255)
    private String doctorName;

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
}
