package com.finstat.backend.packages;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.UuidGenerator;

import java.util.UUID;

@Entity
@Table(name = "medical_packages")
@Getter
@Setter
public class MedicalPackage {

    @Id
    @UuidGenerator
    private UUID id;

    @Column(unique = true, nullable = false, length = 20)
    private String code;

    @Column(length = 200)
    private String name;
}
