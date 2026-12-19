module.exports = (sequelize, DataTypes) => {
  const KehadiranTamu = sequelize.define(
    "KehadiranTamu",
    {
      id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
      },
      acara_id: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      verified_by: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      kode_konfirmasi_hash: {
        type: DataTypes.STRING,
        allowNull: true,
        unique: true,
      },
      nama_tamu: {
        type: DataTypes.STRING(60),
        allowNull: false,
      },
      status_hadir: {
        type: DataTypes.STRING(15),
        allowNull: false,
        validate: {
          isIn: [["HADIR", "TIDAK_HADIR"]],
        },
      },
      jumlah_orang: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 1,
        validate: {
          min: 1,
          max: 10,
        },
      },
      status_verifikasi: {
        type: DataTypes.STRING(20),
        allowNull: false,
        defaultValue: "MENUNGGU",
        validate: {
          isIn: [["MENUNGGU", "TERVERIFIKASI", "DITOLAK"]],
        },
      },
      alasan: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
      bukti_url: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
      ucapan: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      verified_at: {
        type: DataTypes.DATE,
        allowNull: true,
      },
    },
    {
      tableName: "kehadiran_tamu",
      timestamps: true,
      underscored: true,
    }
  );

  KehadiranTamu.associate = (models) => {
    KehadiranTamu.belongsTo(models.AcaraPernikahan, {
      foreignKey: "acara_id",
      as: "acara",
    });
    KehadiranTamu.belongsTo(models.User, {
      foreignKey: "verified_by",
      as: "verifikator",
    });
  };

  return KehadiranTamu;
};
