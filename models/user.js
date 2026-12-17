module.exports = (sequelize, DataTypes) => {
  const User = sequelize.define(
    "User",
    {
      id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
      },
      nama: {
        type: DataTypes.STRING(60),
        allowNull: false,
      },
      email: {
        type: DataTypes.STRING(100),
        allowNull: false,
        unique: true,
        validate: {
          isEmail: true,
        },
      },
      password: {
        type: DataTypes.STRING,
        allowNull: false,
      },
      role: {
        type: DataTypes.STRING(10),
        allowNull: false,
        defaultValue: "MEMPELAI",
        validate: {
          isIn: [["PANITIA", "MEMPELAI"]],
        },
      },
      status: {
        type: DataTypes.STRING(15),
        allowNull: false,
        defaultValue: "AKTIF",
        validate: {
          isIn: [["AKTIF", "NONAKTIF"]],
        },
      },
    },
    {
      tableName: "users",
      timestamps: true,
      underscored: true,
    }
  );

  User.associate = (models) => {
    User.hasMany(models.RefreshToken, {
      foreignKey: "user_id",
      as: "refreshTokens",
    });
    User.hasMany(models.AcaraPernikahan, {
      foreignKey: "mempelai_id",
      as: "acara",
    });
    User.hasMany(models.KehadiranTamu, {
      foreignKey: "verified_by",
      as: "verifikasi",
    });
  };

  return User;
};
