package com.finstat.backend.report_constructor;

import io.hypersistence.utils.hibernate.type.json.JsonBinaryType;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.Type;
import org.hibernate.annotations.UuidGenerator;

import java.util.Map;
import java.util.UUID;

@Entity
@Table(
    name = "column_formula_periods",
    uniqueConstraints = @UniqueConstraint(columnNames = {"column_id", "package_code", "valid_from"})
)
@Getter
@Setter
class ColumnFormulaPeriod {

    @Id
    @UuidGenerator
    private UUID id;

    @Column(name = "column_id", nullable = false)
    private UUID columnId;

    @Column(name = "package_code", nullable = false, length = 20)
    private String packageCode;

    @Column(name = "valid_from", nullable = false, length = 7)
    private String validFrom;

    @Column(name = "valid_to", length = 7)
    private String validTo;

    @Column(name = "formula_expression", nullable = false, columnDefinition = "TEXT")
    private String formulaExpression;

    @Type(JsonBinaryType.class)
    @Column(name = "formula_ast", nullable = false, columnDefinition = "jsonb")
    private Map<String, Object> formulaAst;
}
