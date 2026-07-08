package com.finstat.backend.coefficients;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.UuidGenerator;

import java.math.BigDecimal;
import java.util.UUID;

@Entity
@Table(name = "coefficient_scalar_periods")
@Getter
@Setter
class CoefficientScalarPeriod {

    @Id
    @UuidGenerator
    private UUID id;

    @Column(name = "coefficient_id", nullable = false)
    private UUID coefficientId;

    @Column(name = "valid_from", nullable = false, length = 7)
    private String validFrom;

    @Column(name = "valid_to", length = 7)
    private String validTo;

    @Column(name = "value", nullable = false, precision = 15, scale = 6)
    private BigDecimal value;
}
