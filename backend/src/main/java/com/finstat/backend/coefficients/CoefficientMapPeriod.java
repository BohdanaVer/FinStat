package com.finstat.backend.coefficients;

import io.hypersistence.utils.hibernate.type.json.JsonBinaryType;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.Type;
import org.hibernate.annotations.UuidGenerator;

import java.math.BigDecimal;
import java.util.Map;
import java.util.UUID;

@Entity
@Table(name = "coefficient_map_periods")
@Getter
@Setter
class CoefficientMapPeriod {

    @Id
    @UuidGenerator
    private UUID id;

    @Column(name = "entry_id", nullable = false)
    private UUID entryId;

    @Column(name = "valid_from", nullable = false, length = 7)
    private String validFrom;

    @Column(name = "valid_to", length = 7)
    private String validTo;

    @Type(JsonBinaryType.class)
    @Column(name = "values", columnDefinition = "jsonb", nullable = false)
    private Map<String, BigDecimal> values;
}
