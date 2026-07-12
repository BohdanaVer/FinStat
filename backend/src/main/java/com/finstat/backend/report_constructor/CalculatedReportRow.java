package com.finstat.backend.report_constructor;

import io.hypersistence.utils.hibernate.type.json.JsonBinaryType;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.Type;
import org.hibernate.annotations.UuidGenerator;

import java.time.LocalDateTime;
import java.util.Map;
import java.util.UUID;

@Entity
@Table(
    name = "calculated_report_rows",
    uniqueConstraints = @UniqueConstraint(columnNames = {"template_id", "medical_case_id", "report_year", "report_month"})
)
@Getter
@Setter
class CalculatedReportRow {

    @Id
    @UuidGenerator
    private UUID id;

    @Column(name = "template_id", nullable = false)
    private UUID templateId;

    @Column(name = "medical_case_id", nullable = false)
    private UUID medicalCaseId;

    @Column(name = "report_year", nullable = false)
    private int reportYear;

    @Column(name = "report_month", nullable = false)
    private int reportMonth;

    @Type(JsonBinaryType.class)
    @Column(name = "column_values", nullable = false, columnDefinition = "jsonb")
    private Map<String, Object> columnValues;

    @Type(JsonBinaryType.class)
    @Column(name = "remarks_flags", nullable = false, columnDefinition = "jsonb")
    private Map<String, Object> remarksFlags;

    @Column(name = "remarks_list", columnDefinition = "text[]")
    private String[] remarksList;

    // false = the row filter excluded this case, so CALCULATED columns/remarks are blank
    // (the row itself is kept, with its RAW columns populated).
    @Column(name = "included", columnDefinition = "boolean not null default true")
    private boolean included = true;

    @Column(name = "calculated_at")
    private LocalDateTime calculatedAt;
}
