package com.finstat.backend.hr;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.UuidGenerator;

import java.math.BigDecimal;
import java.util.UUID;

/**
 * Призначення професії лікарю зі ставкою, по періодах ("YYYY-MM").
 * Лікар може мати кілька ОДНОЧАСНИХ професій (різні professionId).
 * У межах однієї пари (doctorId, professionId) періоди не перетинаються; дірки дозволені.
 */
@Entity
@Table(name = "hr_doctor_profession_periods")
@Getter
@Setter
class DoctorProfessionPeriod {

    @Id
    @UuidGenerator
    private UUID id;

    @Column(name = "doctor_id", nullable = false)
    private UUID doctorId;

    @Column(name = "profession_id", nullable = false)
    private UUID professionId;

    @Column(name = "valid_from", nullable = false, length = 7)
    private String validFrom;

    @Column(name = "valid_to", length = 7)
    private String validTo;

    /** Ставка: 0.25 / 0.5 / 0.75 / 1.0 / 1.25 / 1.5 */
    @Column(name = "rate", nullable = false, precision = 6, scale = 4)
    private BigDecimal rate;
}
