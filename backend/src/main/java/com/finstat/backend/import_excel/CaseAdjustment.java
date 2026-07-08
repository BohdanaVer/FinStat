package com.finstat.backend.import_excel;

import io.hypersistence.utils.hibernate.type.json.JsonBinaryType;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.Type;
import org.hibernate.annotations.UuidGenerator;

import java.math.BigDecimal;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

@Entity
@Table(name = "case_adjustments")
@Getter
@Setter
public class CaseAdjustment {

    @Id
    @UuidGenerator
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "medical_case_id")
    private MedicalCase medicalCase;

    @Column(name = "medical_case_id", insertable = false, updatable = false)
    private UUID medicalCaseId;

    @Column(name = "id_emz_ref", length = 100)
    private String idEmzRef;

    @Column(name = "report_year")
    private Integer reportYear;

    @Column(name = "report_month")
    private Integer reportMonth;

    @Column(name = "amount", precision = 15, scale = 2)
    private BigDecimal amount;

    @Column(name = "package_code", length = 20)
    private String packageCode;

    @Column(name = "service_code", length = 20)
    private String serviceCode;

    @Column(name = "reason", length = 255)
    private String reason;

    @Type(JsonBinaryType.class)
    @Column(name = "dynamic_data", columnDefinition = "jsonb")
    private Map<String, Object> dynamicData = new HashMap<>();
}
