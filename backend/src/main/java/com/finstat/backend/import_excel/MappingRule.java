package com.finstat.backend.import_excel;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.UuidGenerator;

import java.util.UUID;

@Entity
@Table(
    name = "mapping_rules",
    uniqueConstraints = @UniqueConstraint(columnNames = {"table_type_id", "raw_excel_header"})
)
@Getter
@Setter
public class MappingRule {

    @Id
    @UuidGenerator
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "table_type_id")
    private TableTypeSettings tableTypeSettings;

    @Column(name = "raw_excel_header", nullable = false)
    private String rawExcelHeader;

    @Column(name = "system_key", nullable = false)
    private String systemKey;
}
