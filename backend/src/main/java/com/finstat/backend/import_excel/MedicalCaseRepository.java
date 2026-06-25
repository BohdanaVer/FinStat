package com.finstat.backend.import_excel;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;
import java.util.UUID;

interface MedicalCaseRepository extends JpaRepository<MedicalCase, UUID>,
        JpaSpecificationExecutor<MedicalCase> {

    Optional<MedicalCase> findByIdEmz(String idEmz);

    @Modifying
    @Query(value = """
        INSERT INTO medical_cases (
            id, id_emz, report_year, report_month, package_code, service_code,
            treatment_duration, interventions_codes, main_diagnosis, stat_inclusion,
            report_inclusion, doctor_name, start_date, end_date, report_payable_amount,
            eso_date, dynamic_data
        ) VALUES (
            gen_random_uuid(), :idEmz, :reportYear, :reportMonth, :packageCode, :serviceCode,
            :treatmentDuration, CAST(:interventionsCodes AS text[]), :mainDiagnosis, :statInclusion,
            :reportInclusion, :doctorName, CAST(:startDate AS TIMESTAMP), CAST(:endDate AS TIMESTAMP),
            :reportPayableAmount, CAST(:esoDate AS TIMESTAMP), CAST(:dynamicData AS jsonb)
        )
        ON CONFLICT (id_emz) DO UPDATE SET
            report_year = EXCLUDED.report_year,
            report_month = EXCLUDED.report_month,
            package_code = EXCLUDED.package_code,
            service_code = EXCLUDED.service_code,
            treatment_duration = EXCLUDED.treatment_duration,
            interventions_codes = EXCLUDED.interventions_codes,
            main_diagnosis = EXCLUDED.main_diagnosis,
            stat_inclusion = EXCLUDED.stat_inclusion,
            report_inclusion = EXCLUDED.report_inclusion,
            doctor_name = EXCLUDED.doctor_name,
            start_date = EXCLUDED.start_date,
            end_date = EXCLUDED.end_date,
            report_payable_amount = EXCLUDED.report_payable_amount,
            eso_date = COALESCE(EXCLUDED.eso_date, medical_cases.eso_date),
            dynamic_data = COALESCE(medical_cases.dynamic_data, '{}'::jsonb) || COALESCE(EXCLUDED.dynamic_data, '{}'::jsonb)
        """, nativeQuery = true)
    void upsert(
        @Param("idEmz") String idEmz,
        @Param("reportYear") Integer reportYear,
        @Param("reportMonth") Integer reportMonth,
        @Param("packageCode") String packageCode,
        @Param("serviceCode") String serviceCode,
        @Param("treatmentDuration") Integer treatmentDuration,
        @Param("interventionsCodes") String interventionsCodes,
        @Param("mainDiagnosis") String mainDiagnosis,
        @Param("statInclusion") String statInclusion,
        @Param("reportInclusion") String reportInclusion,
        @Param("doctorName") String doctorName,
        @Param("startDate") String startDate,
        @Param("endDate") String endDate,
        @Param("reportPayableAmount") java.math.BigDecimal reportPayableAmount,
        @Param("esoDate") String esoDate,
        @Param("dynamicData") String dynamicData
    );
}
