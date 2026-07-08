package com.finstat.backend.packages;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

interface MedicalPackageRepository extends JpaRepository<MedicalPackage, UUID> {

    List<MedicalPackage> findAllByOrderByCode();

    boolean existsByCode(String code);
}
