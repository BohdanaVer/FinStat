package com.finstat.backend.report_constructor;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.UuidGenerator;

import java.util.UUID;

@Entity
@Table(
    name = "report_columns",
    uniqueConstraints = @UniqueConstraint(columnNames = {"template_id", "column_order"})
)
@Getter
@Setter
class ReportColumn {

    @Id
    @UuidGenerator
    private UUID id;

    @Column(name = "template_id", nullable = false)
    private UUID templateId;

    @Column(name = "column_order", nullable = false)
    private int columnOrder;

    @Column(name = "display_name", nullable = false, length = 200)
    private String displayName;

    @Column(name = "column_type", nullable = false, length = 20)
    private String columnType;

    @Column(name = "source_key", length = 100)
    private String sourceKey;

    // true = intermediate helper column: computed and referable by other columns, but not shown in the report output.
    @Column(name = "hidden", columnDefinition = "boolean not null default false")
    private boolean hidden = false;
}
