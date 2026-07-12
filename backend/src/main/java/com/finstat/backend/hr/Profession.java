package com.finstat.backend.hr;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.UuidGenerator;

import java.util.UUID;

/** Довідник професій (аркуш "Технічна інформація"). Норми — у ProfessionNormPeriod. */
@Entity
@Table(name = "hr_professions")
@Getter
@Setter
public class Profession {

    @Id
    @UuidGenerator
    private UUID id;

    @Column(nullable = false, unique = true, length = 200)
    private String name;
}
